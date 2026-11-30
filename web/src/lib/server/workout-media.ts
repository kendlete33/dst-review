import { randomUUID } from 'node:crypto';
import { env } from '$env/dynamic/private';
import { del, get, put } from '@vercel/blob';
import sharp from 'sharp';
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { exerciseImages, exercises } from './db/schema';
import { getWorkoutDb, requireOwner, WorkoutStoreError, type WorkoutTransaction } from './workout-db';
import { externalExerciseImageSchema } from './workout-input';

export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const MAX_MULTIPART_BYTES = MAX_IMAGE_BYTES + 64 * 1024;
const IMAGE_TYPES = new Map([['image/jpeg', 'jpeg'], ['image/png', 'png'], ['image/webp', 'webp']]);
const text = (max: number) => z.string().trim().max(max).nullable().transform((value) => value || null);
const metadataSchema = z.strictObject({ altText: text(500), caption: text(2000), source: text(2000), license: text(2000), attribution: text(2000) });
export function imageMetadata(form: FormData) {
	return metadataSchema.parse(Object.fromEntries(['altText', 'caption', 'source', 'license', 'attribution'].map((key) => [key, typeof form.get(key) === 'string' ? form.get(key) : null])));
}
function blobOptions() {
	if (!env.BLOB_READ_WRITE_TOKEN) throw new WorkoutStoreError('conflict', 'Image uploads are not configured yet. You can add an image URL instead.');
	return { token: env.BLOB_READ_WRITE_TOKEN };
}
async function lockExercise(tx: WorkoutTransaction, ownerId: string, exerciseId: string) {
	const [exercise] = await tx.select().from(exercises).where(and(eq(exercises.ownerId, ownerId), eq(exercises.id, exerciseId))).for('update');
	if (!exercise) throw new WorkoutStoreError('not_found', 'Exercise not found.');
	return exercise;
}
async function ownedImages(tx: WorkoutTransaction, ownerId: string, exerciseId: string) {
	return tx.select().from(exerciseImages).where(and(eq(exerciseImages.ownerId, ownerId), eq(exerciseImages.exerciseId, exerciseId))).orderBy(asc(exerciseImages.position));
}

/** Bound the actual request stream, including requests without Content-Length, before formData buffers it. */
export async function readImageUpload(request: Request): Promise<FormData> {
	if (!request.headers.get('content-type')?.startsWith('multipart/form-data;')) throw new WorkoutStoreError('invalid', 'Use a multipart image upload.');
	const declared = request.headers.get('content-length');
	if (declared && (!/^\d+$/.test(declared) || Number(declared) > MAX_MULTIPART_BYTES)) throw new WorkoutStoreError('invalid', 'Choose an image smaller than 3 MB.');
	if (!request.body) throw new WorkoutStoreError('invalid', 'Choose an image to upload.');
	const reader = request.body.getReader();
	const chunks: Uint8Array[] = [];
	let size = 0;
	try {
		while (true) {
			const part = await reader.read();
			if (part.done) break;
			size += part.value.byteLength;
			if (size > MAX_MULTIPART_BYTES) { await reader.cancel(); throw new WorkoutStoreError('invalid', 'Choose an image smaller than 3 MB.'); }
			chunks.push(part.value);
		}
	} finally { reader.releaseLock(); }
	const bytes = new Uint8Array(size);
	let offset = 0;
	for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
	try { return await new Response(bytes, { headers: { 'content-type': request.headers.get('content-type')! } }).formData(); }
	catch { throw new WorkoutStoreError('invalid', 'The upload form could not be read. Choose the image again.'); }
}

export async function uploadExerciseImage(ownerId: string, exerciseId: string, form: FormData) {
	requireOwner(ownerId);
	const metadata = imageMetadata(form);
	const file = form.get('file');
	if (!(file instanceof File) || !file.size || file.size > MAX_IMAGE_BYTES || !IMAGE_TYPES.has(file.type)) throw new WorkoutStoreError('invalid', 'Choose a JPEG, PNG or WebP image smaller than 3 MB.');
	// Authorize before decoding or contacting Blob. Recheck under the parent lock before persistence.
	const [exercise] = await getWorkoutDb().select({ id: exercises.id }).from(exercises).where(and(eq(exercises.ownerId, ownerId), eq(exercises.id, exerciseId)));
	if (!exercise) throw new WorkoutStoreError('not_found', 'Exercise not found.');
	let normalized: Buffer;
	try {
		const bytes = Buffer.from(await file.arrayBuffer());
		const decoder = sharp(bytes, { failOn: 'warning', limitInputPixels: 25_000_000, animated: false });
		const info = await decoder.metadata();
		if (info.format !== IMAGE_TYPES.get(file.type) || !info.width || !info.height || (info.pages ?? 1) > 1) throw new Error('Unsupported image');
		normalized = await decoder.rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
		if (!normalized.length || normalized.length > MAX_IMAGE_BYTES) throw new Error('Image too large');
	} catch { throw new WorkoutStoreError('invalid', 'This image could not be decoded. Try another JPEG, PNG or WebP.'); }
	const options = blobOptions();
	let uploadedPath: string | undefined;
	try {
		return await getWorkoutDb().transaction(async (tx) => {
			await lockExercise(tx, ownerId, exerciseId);
			const images = await ownedImages(tx, ownerId, exerciseId);
			if (images.length >= 20) throw new WorkoutStoreError('invalid', 'Use up to 20 images per exercise.');
			const blob = await put(`workouts/${encodeURIComponent(ownerId)}/${exerciseId}/${randomUUID()}.webp`, normalized, { ...options, access: 'private', contentType: 'image/webp', addRandomSuffix: false, allowOverwrite: false });
			uploadedPath = blob.pathname;
			const [image] = await tx.insert(exerciseImages).values({ ...metadata, ownerId, exerciseId, position: images.length ? images[images.length - 1].position + 1 : 0, blobPathname: blob.pathname, contentType: 'image/webp', byteSize: normalized.length }).returning();
			return image;
		});
	} catch (error) {
		// Also clean up if the database commit fails after the insert.
		if (uploadedPath) await del(uploadedPath, options);
		throw error;
	}
}

export async function addExternalExerciseImage(ownerId: string, exerciseId: string, form: FormData) {
	requireOwner(ownerId);
	const value = externalExerciseImageSchema.parse({ ...imageMetadata(form), externalUrl: form.get('externalUrl') });
	return getWorkoutDb().transaction(async (tx) => {
		await lockExercise(tx, ownerId, exerciseId);
		const images = await ownedImages(tx, ownerId, exerciseId);
		if (images.length >= 20) throw new WorkoutStoreError('invalid', 'Use up to 20 images per exercise.');
		const [image] = await tx.insert(exerciseImages).values({ ...value, ownerId, exerciseId, position: images.length ? images[images.length - 1].position + 1 : 0 }).returning();
		return image;
	});
}

export async function updateExerciseImage(ownerId: string, exerciseId: string, imageId: string, form: FormData) {
	requireOwner(ownerId);
	const metadata = imageMetadata(form);
	return getWorkoutDb().transaction(async (tx) => {
		await lockExercise(tx, ownerId, exerciseId);
		const [image] = await tx.update(exerciseImages).set({ ...metadata, updatedAt: new Date() }).where(and(eq(exerciseImages.ownerId, ownerId), eq(exerciseImages.exerciseId, exerciseId), eq(exerciseImages.id, imageId))).returning();
		if (!image) throw new WorkoutStoreError('not_found', 'Image not found.');
		return image;
	});
}

export async function moveExerciseImage(ownerId: string, exerciseId: string, imageId: string, direction: 'up' | 'down') {
	requireOwner(ownerId);
	return getWorkoutDb().transaction(async (tx) => {
		await lockExercise(tx, ownerId, exerciseId);
		const images = await ownedImages(tx, ownerId, exerciseId);
		const index = images.findIndex((image) => image.id === imageId);
		if (index < 0) throw new WorkoutStoreError('not_found', 'Image not found.');
		const other = images[index + (direction === 'up' ? -1 : 1)];
		if (!other) return;
		const current = images[index];
		const scope = (id: string) => and(eq(exerciseImages.ownerId, ownerId), eq(exerciseImages.exerciseId, exerciseId), eq(exerciseImages.id, id));
		// Vacate a positive spare position before swapping the immediate unique ordering constraint.
		await tx.update(exerciseImages).set({ position: images[images.length - 1].position + 1 }).where(scope(current.id));
		await tx.update(exerciseImages).set({ position: current.position, updatedAt: new Date() }).where(scope(other.id));
		await tx.update(exerciseImages).set({ position: other.position, updatedAt: new Date() }).where(scope(current.id));
	});
}

export async function removeExerciseImage(ownerId: string, exerciseId: string, imageId: string) {
	requireOwner(ownerId);
	return getWorkoutDb().transaction(async (tx) => {
		await lockExercise(tx, ownerId, exerciseId);
		const [image] = await tx.select().from(exerciseImages).where(and(eq(exerciseImages.ownerId, ownerId), eq(exerciseImages.exerciseId, exerciseId), eq(exerciseImages.id, imageId)));
		if (!image) throw new WorkoutStoreError('not_found', 'Image not found.');
		if (image.blobPathname) await del(image.blobPathname, blobOptions());
		await tx.delete(exerciseImages).where(and(eq(exerciseImages.ownerId, ownerId), eq(exerciseImages.exerciseId, exerciseId), eq(exerciseImages.id, imageId)));
	});
}

export async function serveExerciseImage(ownerId: string, imageId: string, ifNoneMatch?: string): Promise<Response> {
	requireOwner(ownerId);
	const [image] = await getWorkoutDb().select().from(exerciseImages).where(and(eq(exerciseImages.ownerId, ownerId), eq(exerciseImages.id, imageId)));
	if (!image?.blobPathname) return new Response('Image not found.', { status: 404, headers: { 'Cache-Control': 'no-store' } });
	const blob = await get(image.blobPathname, { ...blobOptions(), access: 'private', ifNoneMatch });
	if (!blob) return new Response('Image not found.', { status: 404, headers: { 'Cache-Control': 'no-store' } });
	const headers = { 'Content-Type': 'image/webp', 'Cache-Control': 'private, no-cache', 'ETag': blob.blob.etag, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox", 'Vary': 'Cookie' };
	return new Response(blob.statusCode === 304 ? null : blob.stream, { status: blob.statusCode, headers });
}

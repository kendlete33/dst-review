import type { Reroute } from '@sveltejs/kit';
import { getWorkoutRoute } from '$lib/host-routing';

export const reroute: Reroute = ({ url }) => getWorkoutRoute(url);

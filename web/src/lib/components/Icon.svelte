<script lang="ts">
	export type IconName =
		| 'sun'
		| 'calendar'
		| 'tasks'
		| 'inbox'
		| 'folder'
		| 'notes'
		| 'check'
		| 'search'
		| 'plus'
		| 'chevron'
		| 'close'
		| 'menu'
		| 'logout'
		| 'filter'
		| 'copy'
		| 'sidebar'
		| 'eye'
		| 'edit'
		| 'split'
		| 'link'
		| 'timer'
		| 'play'
		| 'pause'
		| 'reset'
		| 'popout';
	let { name, size = 18 }: { name: IconName; size?: number } = $props();
	const paths: Record<IconName, string> = {
		sun: 'M12 3V1m0 22v-2M3 12H1m22 0h-2M5.6 5.6 4.2 4.2m15.6 15.6-1.4-1.4m0-12.8 1.4-1.4M4.2 19.8l1.4-1.4M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0',
		calendar: 'M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2Zm3 10h2m4 0h2m-8 3h2',
		tasks: 'm3 6 1 1 2-2m-3 7 1 1 2-2m-3 7 1 1 2-2M10 6h11M10 12h11M10 18h11',
		inbox: 'M3 13h5l2 3h4l2-3h5M7 4h10l4 9v7H3v-7l4-9Z',
		folder: 'M3 6V4h6l3 3h9v13H3V6Z',
		notes: 'M5 3h14v18H5V3Zm4 5h6m-6 4h6m-6 4h4',
		check: 'm5 12 4 4L19 6',
		search: 'm16 16 5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
		plus: 'M12 5v14M5 12h14',
		chevron: 'm9 5 7 7-7 7',
		close: 'm6 6 12 12M18 6 6 18',
		menu: 'M4 6h16M4 12h16M4 18h16',
		logout: 'M9 3H3v18h6m6-14 5 5-5 5m-7-5h12',
		filter: 'M3 6h18M6 12h12m-9 6h6',
		copy: 'M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2M8 5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2H8V5Zm2 4h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z',
		sidebar: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm6 0v16',
		eye: 'M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
		edit: 'M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7m-1.5-9.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5Z',
		split: 'M3 4h18a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm9 0v16',
		link: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71m-2.12 6.36A5 5 0 0 0 2.1 14.6l3 3a5 5 0 0 0 7.07 0l1.71-1.71',
		timer: 'M12 8v4.5l3 1.8M9 2h6m6 10a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
		play: 'M8 5.5v13l11-6.5-11-6.5Z',
		pause: 'M9.5 5v14m5-14v14',
		reset: 'M3.5 12a8.5 8.5 0 1 0 2.9-6.4L2.5 9M2.5 4v5h5',
		popout: 'M14 3.5h6.5V10m0-6.5L12 12m5.5 2.5V19a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V8A1.5 1.5 0 0 1 5 6.5h4.5'
	};
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="1.6"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	<path d={paths[name]} />
</svg>

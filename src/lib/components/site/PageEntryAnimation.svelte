<script>
	import { onMount, onDestroy, tick } from 'svelte';
	import { browser } from '$app/environment';
	import { page as pageState } from '$app/state';
	import gsap from 'gsap';
	import { computePageEntrySchedule } from '$lib/edit/editor.svelte.js';
	import { live } from '$lib/live/live.svelte.js';
	import { collectContentItems } from '$lib/navigation/content-items.js';

	let enterTween = null;
	let destroyed = false;

	onMount(() => {
		if (!browser) return;
		destroyed = false;
		const html = document.documentElement;
		html.dataset.cemBooted = '1';
		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (reduce) {
			html.classList.remove('cem-intro-pending', 'cem-intro-running');
			return;
		}
		// Laisse le temps aux données dynamiques côté client (panier local,
		// pagination, etc.) de se rendre avant de collecter les éléments à animer.
		html.classList.add('cem-intro-pending');
		const start = async () => {
			await tick();
			await new Promise((resolve) => requestAnimationFrame(resolve));
			if (destroyed) return;
			const theme = live.site?.theme || pageState.data?.site?.theme || {};
			const schedule = computePageEntrySchedule(theme, { navigation: true });
			const main = document.querySelector('.cem-site main');
			const items = main ? collectContentItems(main) : [];
			if (!schedule || !items.length) {
				html.classList.remove('cem-intro-pending', 'cem-intro-running');
				return;
			}
			html.classList.add('cem-intro-running');
			gsap.killTweensOf(items);
			gsap.set(items, { y: 26, opacity: 0 });
			const baseDuration = Math.max(
				0.05,
				schedule.contentDuration ?? schedule.dynamic.duration / 1000
			);
			const baseStagger = Math.max(0, schedule.contentStagger ?? schedule.dynamic.stagger / 1000);
			const timeline = gsap.timeline({
				delay: schedule.contentDelay,
				onStart: () => {
					window.dispatchEvent(new CustomEvent('cem:page-h1-animate'));
				},
				onComplete: () => {
					html.classList.remove('cem-intro-pending', 'cem-intro-running');
				}
			});
			let position = 0;
			for (const el of items) {
				timeline.to(
					el,
					{
						y: 0,
						opacity: 1,
						duration: baseDuration,
						ease: schedule.dynamic.gsapEase,
						clearProps: 'transform,opacity'
					},
					position
				);
				position += baseStagger;
			}
			enterTween = timeline;
			requestAnimationFrame(() => {
				window.dispatchEvent(new CustomEvent('cem:page-enter', { detail: { schedule } }));
				html.classList.remove('cem-intro-pending');
			});
		};
		void start();
	});

	onDestroy(() => {
		destroyed = true;
		enterTween?.kill();
		enterTween = null;
		if (browser) {
			document.documentElement.classList.remove('cem-intro-pending', 'cem-intro-running');
		}
	});
</script>

<span hidden aria-hidden="true"></span>

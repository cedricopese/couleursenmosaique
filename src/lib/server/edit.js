function cleanString(value, max = 5000) {
	return String(value ?? '')
		.replace(/\0/g, '')
		.slice(0, max);
}

function cleanUrl(value, fallback = '') {
	const str = cleanString(value, 900).trim();
	if (!str) return fallback;
	if (/^(https?:\/\/|\/|#|mailto:|tel:)/i.test(str)) return str;
	if (/^[a-z0-9._/-]+$/i.test(str)) return `/${str.replace(/^\/+/, '')}`;
	return fallback;
}

function cleanColor(value, fallback = '#000000') {
	const str = cleanString(value, 60).trim();
	if (!str) return fallback;
	if (/^#[0-9a-f]{3,8}$/i.test(str)) return str;
	if (/^(rgb|hsl)a?\([\d\s.,%/+-]+\)$/i.test(str)) return str;
	if (/^[a-z]{3,20}$/i.test(str)) return str;
	return fallback;
}

function cleanImage(image) {
	if (!image || typeof image !== 'object') return null;
	return {
		src: cleanUrl(image.src, ''),
		alt: cleanString(image.alt, 300)
	};
}

function cleanStrings(list, maxItems = 100) {
	if (!Array.isArray(list)) return [];
	return list.slice(0, maxItems).map((item) => cleanString(item, 5000));
}

function cleanImages(list, maxItems = 40) {
	if (!Array.isArray(list)) return [];
	return list
		.slice(0, maxItems)
		.map(cleanImage)
		.filter((image) => image && image.src);
}

function cleanBlock(block) {
	if (!block || typeof block !== 'object') return null;
	const type = cleanString(block.type, 40);
	const base = { id: cleanString(block.id, 80) || `${type}-${Math.random().toString(36).slice(2, 8)}`, type };

	switch (type) {
		case 'section':
			return {
				...base,
				heading: cleanString(block.heading, 300),
				paragraphs: cleanStrings(block.paragraphs),
				images: cleanImages(block.images),
				image_layout: block.image_layout === 'duo' ? 'duo' : ''
			};
		case 'faq':
			return {
				...base,
				heading: cleanString(block.heading, 300),
				items: (Array.isArray(block.items) ? block.items : []).slice(0, 100).map((item) => ({
					question: cleanString(item?.question, 1000),
					answer: cleanString(item?.answer, 5000)
				}))
			};
		case 'list':
			return {
				...base,
				heading: cleanString(block.heading, 300),
				className: cleanString(block.className, 120),
				items: cleanStrings(block.items, 100),
				cta:
					block.cta && typeof block.cta === 'object'
						? {
								label: cleanString(block.cta.label, 120),
								href: cleanUrl(block.cta.href, '#')
							}
						: null
			};
		case 'gallery':
			return {
				...base,
				heading: cleanString(block.heading, 300),
				images: cleanImages(block.images, 60)
			};
		case 'profile':
			return {
				...base,
				heading: cleanString(block.heading, 300),
				paragraphs: cleanStrings(block.paragraphs),
				images: cleanImages(block.images),
				subsections: (Array.isArray(block.subsections) ? block.subsections : [])
					.slice(0, 30)
					.map((sub) => ({
						heading: cleanString(sub?.heading, 300),
						paragraphs: cleanStrings(sub?.paragraphs)
					}))
			};
		case 'contact':
			return {
				...base,
				text: cleanString(block.text, 3000),
				show_booking: block.show_booking !== false
			};
		case 'reservation':
			return {
				...base,
				heading: cleanString(block.heading, 300),
				text: cleanString(block.text, 3000),
				note: cleanString(block.note, 3000)
			};
		default:
			return null;
	}
}

export function sanitizeDoc(doc) {
	if (!doc || typeof doc !== 'object') throw new Error('Document invalide.');
	return {
		title: cleanString(doc.title, 300),
		blocks: (Array.isArray(doc.blocks) ? doc.blocks : []).slice(0, 80).map(cleanBlock).filter(Boolean)
	};
}

export function sanitizeSite(site) {
	if (!site || typeof site !== 'object') return null;
	const out = {};

	if (site.identity && typeof site.identity === 'object') {
		const identity = {};
		for (const [key, value] of Object.entries(site.identity)) {
			if (!/^[a-z_]+$/i.test(key)) continue;
			if (key.endsWith('_href')) identity[key] = cleanUrl(value, '/');
			else identity[key] = cleanString(value, 1000);
		}
		out.identity = identity;
	}

	if (site.theme && typeof site.theme === 'object') {
		const theme = {};
		for (const [key, value] of Object.entries(site.theme)) {
			if (!/^[a-z0-9_]+$/i.test(key)) continue;
			if (key.startsWith('parallax_speed_')) {
				const num = Number(value);
				theme[key] = Number.isFinite(num) ? Math.max(0, Math.min(0.95, num)) : 0.2;
			} else {
				theme[key] = cleanColor(value, '#000000');
			}
		}
		out.theme = theme;
	}

	if (Array.isArray(site.navigation)) {
		out.navigation = site.navigation.slice(0, 20).map((item) => ({
			label: cleanString(item?.label, 120),
			href: cleanUrl(item?.href, '#')
		}));
	}

	if (site.reservation && typeof site.reservation === 'object') {
		out.reservation = {
			intro: cleanString(site.reservation.intro, 3000),
			note: cleanString(site.reservation.note, 3000),
			max_participants: Math.max(
				1,
				Math.min(20, Math.floor(Number(site.reservation.max_participants) || 5))
			)
		};
	}

	return out;
}

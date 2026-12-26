/**
 * Retire l'historique cité d'un e-mail (réponse Roundcube, Gmail, Outlook…)
 * pour ne conserver que le nouveau message rédigé par l'expéditeur.
 * Module pur partagé serveur / client.
 */

function looksLikeQuoteHeader(line, previousLine) {
	const trimmed = String(line || '').trim();
	if (!trimmed) return false;
	if (/^-{2,}\s*(?:Original Message|Message d['’]origine|Message transféré|Forwarded message|Message initial)\s*-{2,}$/i.test(trimmed)) {
		return true;
	}
	if (/^(?:Le|On)\s.+?(?:a\s+[ée]crit|wrote)\s*:\s*$/i.test(trimmed)) return true;
	if (/^(?:a\s+[ée]crit|wrote)\s*:\s*$/i.test(trimmed)) {
		return /@|\d{2,4}[\/.\s-]\d{2,4}/.test(String(previousLine || ''));
	}
	if (/(?:a\s+[ée]crit|wrote)\s*:\s*$/i.test(trimmed)) {
		const context = `${previousLine || ''} ${trimmed}`;
		if (/@|\d{4}|\d{2}[\/.]\d{2}/.test(context)) return true;
	}
	return false;
}

function looksLikeOutlookHeader(lines, index) {
	const line = String(lines[index] || '').trim();
	const next = `${lines[index + 1] || ''}\n${lines[index + 2] || ''}`;
	if (/^_{5,}$/.test(line) && /^(?:De|From)\s*:/im.test(next)) return true;
	if (/^(?:De|From)\s*:\s*.+$/i.test(line) && /^(?:Envoyé|Sent|Date)\s*:/im.test(next)) {
		return true;
	}
	return false;
}

export function stripHtmlQuotedReply(input) {
	let html = String(input ?? '');
	if (!html.trim()) return '';
	// Blocs de citation HTML (Gmail, Roundcube, Thunderbird, Apple Mail, Outlook…).
	html = html.replace(/<blockquote\b[\s\S]*?<\/blockquote>/gi, ' ');
	html = html.replace(
		/<div[^>]*(?:class\s*=\s*["'][^"']*(?:gmail_quote|moz-cite-prefix|outlookMessageHeader|yahoo_quoted)[^"']*["']|id\s*=\s*["'](?:appendonsend|divRplyFwdMsg|mail-editor-reference-message-container|mail-editor-reference-message-container)[^"']*["'])[\s\S]*$/i,
		' '
	);
	html = html.replace(
		/<div[^>]*id\s*=\s*["'](?:appendonsend|divRplyFwdMsg)["'][^>]*>[\s\S]*$/i,
		' '
	);
	return html;
}

export function stripQuotedReply(input) {
	const text = String(input ?? '').replace(/\r\n?/g, '\n');
	if (!text.trim()) return '';
	const lines = text.split('\n');
	const kept = [];
	let inQuote = false;
	for (let index = 0; index < lines.length; index += 1) {
		const line = lines[index];
		const trimmed = line.trim();
		if (
			/^-{2,}\s*(?:Message d['’]origine|Original Message|Message transféré|Forwarded message)\s*-{2,}$/i.test(
				trimmed
			)
		) {
			break;
		}
		if (looksLikeOutlookHeader(lines, index)) break;
		if (looksLikeQuoteHeader(trimmed, lines[index - 1])) {
			if (/^(?:a\s+[ée]crit|wrote)\s*:\s*$/i.test(trimmed) && kept.length) {
				const previous = String(kept[kept.length - 1] || '').trim();
				if (/^(?:Le|On)\s/i.test(previous) || /@|\d{2,4}[\/.]\d{2,4}/.test(previous)) {
					kept.pop();
				}
			}
			inQuote = true;
			continue;
		}
		if (/^\s*>/.test(line)) {
			inQuote = true;
			continue;
		}
		if (inQuote) {
			if (!trimmed) continue;
			inQuote = false;
		}
		kept.push(line);
	}
	const cleaned = kept
		.join('\n')
		.replace(/[ \t]+$/gm, '')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
	return cleaned;
}

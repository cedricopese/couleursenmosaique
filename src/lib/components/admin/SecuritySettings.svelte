<script>
	import { onMount } from 'svelte';
	import Icon from '$lib/components/ui/AdminIcon.svelte';
	import { notify } from '$lib/ui/toast.svelte.js';

	let loading = $state(true);
	let busyAction = $state('');
	let status = $state({
		enabled: false,
		pending: false,
		recoveryCodesRemaining: 0,
		disabledForAccount: false
	});
	let setupData = $state(null);
	let code = $state('');
	let enableCode = $state('');
	let recoveryCodes = $state([]);
	let error = $state('');

	async function loadStatus() {
		loading = true;
		try {
			const res = await fetch('/api/admin/security', { cache: 'no-store' });
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Chargement impossible.');
			status = {
				enabled: Boolean(result?.enabled),
				pending: Boolean(result?.pending),
				recoveryCodesRemaining: Number(result?.recoveryCodesRemaining) || 0,
				disabledForAccount: Boolean(result?.disabledForAccount)
			};
		} catch (err) {
			error = err.message || 'Chargement impossible.';
		} finally {
			loading = false;
		}
	}

	async function postAction(action, payload = {}) {
		const res = await fetch('/api/admin/security', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ action, ...payload })
		});
		const result = await res.json().catch(() => null);
		if (!res.ok) throw new Error(result?.message || 'Action impossible.');
		return result;
	}

	async function startSetup() {
		error = '';
		busyAction = 'setup';
		try {
			const result = await postAction('setup');
			let qrDataUrl = '';
			try {
				const mod = await import('qrcode');
				const QRCode = mod.default || mod;
				qrDataUrl = await QRCode.toDataURL(result.otpauthUri, {
					width: 230,
					margin: 1,
					color: { dark: '#111827', light: '#ffffff' }
				});
			} catch (qrError) {
				console.warn('[mfa] QR code indisponible :', qrError?.message || qrError);
			}
			setupData = {
				secret: result.secret || '',
				otpauthUri: result.otpauthUri || '',
				qrDataUrl
			};
			enableCode = '';
			if (result.status) status = { ...status, ...result.status };
		} catch (err) {
			error = err.message || 'Action impossible.';
			notify.error(error);
		} finally {
			busyAction = '';
		}
	}

	async function cancelSetup() {
		error = '';
		busyAction = 'cancel';
		try {
			const result = await postAction('cancel_setup');
			setupData = null;
			enableCode = '';
			if (result.status) status = { ...status, ...result.status };
		} catch (err) {
			error = err.message || 'Action impossible.';
		} finally {
			busyAction = '';
		}
	}

	async function enableMfa(event) {
		event.preventDefault();
		error = '';
		if (!enableCode.trim()) {
			error = 'Saisissez le code à 6 chiffres affiché par votre application.';
			return;
		}
		busyAction = 'enable';
		try {
			const result = await postAction('enable', { code: enableCode.trim() });
			status = { ...status, ...(result.status || {}) };
			recoveryCodes = Array.isArray(result.recoveryCodes) ? result.recoveryCodes : [];
			setupData = null;
			enableCode = '';
			notify.success('Double authentification activée.');
		} catch (err) {
			error = err.message || 'Activation impossible.';
			notify.error(error);
		} finally {
			busyAction = '';
		}
	}

	async function disableMfa() {
		error = '';
		if (!code.trim()) {
			error = 'Saisissez un code de vérification ou un code de secours.';
			return;
		}
		if (!confirm('Désactiver la double authentification sur la connexion admin ?')) return;
		busyAction = 'disable';
		try {
			const result = await postAction('disable', { code: code.trim() });
			status = { ...status, ...(result.status || {}) };
			recoveryCodes = [];
			code = '';
			notify.success('Double authentification désactivée.');
		} catch (err) {
			error = err.message || 'Désactivation impossible.';
			notify.error(error);
		} finally {
			busyAction = '';
		}
	}

	async function regenerateCodes() {
		error = '';
		if (!code.trim()) {
			error = 'Saisissez un code de vérification ou un code de secours.';
			return;
		}
		busyAction = 'regenerate';
		try {
			const result = await postAction('regenerate_codes', { code: code.trim() });
			status = { ...status, ...(result.status || {}) };
			recoveryCodes = Array.isArray(result.recoveryCodes) ? result.recoveryCodes : [];
			code = '';
			notify.success('Nouveaux codes de secours générés.');
		} catch (err) {
			error = err.message || 'Génération impossible.';
			notify.error(error);
		} finally {
			busyAction = '';
		}
	}

	async function copyText(value, label) {
		try {
			await navigator.clipboard.writeText(String(value || ''));
			notify.success(label || 'Copié.');
		} catch {
			notify.error('Copie impossible.');
		}
	}

	onMount(() => {
		void loadStatus();
	});
</script>

<div class="cem-admin-security">
	<section class="cem-admin-detail-card">
		<header class="cem-admin-card-head">
			<p class="cem-admin-eyebrow">Connexion administrateur</p>
			<h3>Double authentification (MFA)</h3>
		</header>

		{#if loading}
			<p class="cem-admin-security-text">Chargement…</p>
		{:else}
			<div class="cem-admin-security-status {status.enabled ? 'is-on' : 'is-off'}">
				<div class="cem-admin-security-status-icon">
					<Icon name={status.enabled ? 'shield' : 'lock'} size={18} />
				</div>
				<div>
					<p class="cem-admin-security-status-title">
						{status.disabledForAccount
							? 'Double authentification retirée'
							: status.enabled
								? 'Double authentification activée'
								: 'Double authentification désactivée'}
					</p>
					<p class="cem-admin-security-status-desc">
						{#if status.disabledForAccount}
							Ce compte se connecte uniquement avec son adresse e-mail et son mot de passe.
						{:else if status.enabled}
							La connexion à l’administration demande maintenant le mot de passe puis un code à 6
							chiffres généré par votre application d’authentification (Google Authenticator, Authy,
							1Password, Microsoft Authenticator…).
						{:else}
							Ajoutez une vérification supplémentaire par code à usage unique lors de la connexion à
							l’administration.
						{/if}
					</p>
				</div>
			</div>

			{#if error}
				<p class="cem-admin-reply-error mt-3">{error}</p>
			{/if}

			{#if setupData}
				<div class="cem-admin-mfa-setup">
					<p class="cem-admin-security-text">
						Scannez ce QR code avec votre application d’authentification, puis saisissez le code à 6
						chiffres qu’elle affiche pour confirmer l’activation.
					</p>
					<div class="cem-admin-mfa-qr-wrap">
						{#if setupData.qrDataUrl}
							<img
								src={setupData.qrDataUrl}
								alt="QR code de configuration de la double authentification"
								class="cem-admin-mfa-qr"
							/>
						{/if}
						<div class="cem-admin-mfa-key">
							<p class="cem-admin-eyebrow">Clé manuelle</p>
							<code>{setupData.secret}</code>
							<button
								type="button"
								class="cem-admin-btn"
								onclick={() => copyText(setupData.secret, 'Clé copiée.')}
							>
								<Icon name="file-text" size={14} /> Copier la clé
							</button>
							<p class="cem-admin-security-hint">
								Si le QR code ne fonctionne pas, saisissez cette clé dans l’application
								(compte : Couleurs En Mosaïque — admin, type : basé sur le temps).
							</p>
						</div>
					</div>
					<form class="cem-admin-mfa-form" onsubmit={enableMfa}>
						<label class="cem-admin-field">
							<span>Code à 6 chiffres de l’application</span>
							<input
								type="text"
								inputmode="numeric"
								autocomplete="one-time-code"
								maxlength="6"
								placeholder="000000"
								bind:value={enableCode}
							/>
						</label>
						<div class="flex flex-wrap items-center gap-2">
							<button
								type="submit"
								class="cem-admin-btn is-primary"
								disabled={busyAction === 'enable'}
							>
								<Icon name="check" size={14} />
								{busyAction === 'enable' ? 'Activation…' : 'Activer la MFA'}
							</button>
							<button
								type="button"
								class="cem-admin-btn"
								disabled={busyAction === 'cancel'}
								onclick={cancelSetup}
							>
								Annuler
							</button>
						</div>
					</form>
				</div>
			{:else if !status.enabled}
				{#if !status.disabledForAccount}
					<div class="cem-admin-detail-actions mt-4">
						<button
							type="button"
							class="cem-admin-btn is-primary"
							disabled={busyAction === 'setup'}
							onclick={startSetup}
						>
							<Icon name="shield" size={14} />
							{busyAction === 'setup' ? 'Préparation…' : 'Configurer la double authentification'}
						</button>
					</div>
				{/if}
			{:else}
				<div class="cem-admin-mfa-enabled-actions">
					<div class="cem-admin-mfa-recovery-count">
						<span class="cem-admin-eyebrow">Codes de secours restants</span>
						<strong>{status.recoveryCodesRemaining} / 8</strong>
					</div>
					<label class="cem-admin-field">
						<span>Code de vérification (application ou code de secours)</span>
						<input
							type="text"
							inputmode="text"
							autocomplete="one-time-code"
							placeholder="123456 ou XXXX-XXXX"
							bind:value={code}
						/>
					</label>
					<div class="flex flex-wrap items-center gap-2">
						<button
							type="button"
							class="cem-admin-btn"
							disabled={busyAction === 'regenerate'}
							onclick={regenerateCodes}
						>
							<Icon name="rotate" size={14} />
							{busyAction === 'regenerate' ? 'Génération…' : 'Régénérer les codes de secours'}
						</button>
						<button
							type="button"
							class="cem-admin-btn is-danger"
							disabled={busyAction === 'disable'}
							onclick={disableMfa}
						>
							<Icon name="lock" size={14} />
							{busyAction === 'disable' ? 'Désactivation…' : 'Désactiver la MFA'}
						</button>
					</div>
				</div>
			{/if}

			{#if recoveryCodes.length > 0}
				<div class="cem-admin-mfa-codes">
					<div class="cem-admin-mfa-codes-head">
						<div>
							<p class="cem-admin-eyebrow">Codes de secours</p>
							<p class="cem-admin-security-hint">
								Conservez ces codes dans un endroit sûr. Chaque code permet de se connecter une
								seule fois si vous perdez votre application. Ils ne seront plus affichés ensuite.
							</p>
						</div>
						<button
							type="button"
							class="cem-admin-btn"
							onclick={() => copyText(recoveryCodes.join('\n'), 'Codes de secours copiés.')}
						>
							<Icon name="file-text" size={14} /> Tout copier
						</button>
					</div>
					<ul class="cem-admin-mfa-code-list">
						{#each recoveryCodes as recoveryCode (recoveryCode)}
							<li>{recoveryCode}</li>
						{/each}
					</ul>
					<div class="cem-admin-detail-actions">
						<button
							type="button"
							class="cem-admin-btn"
							onclick={() => (recoveryCodes = [])}
						>
							J’ai enregistré mes codes
						</button>
					</div>
				</div>
			{/if}
		{/if}
	</section>

	<aside class="grid content-start gap-4">
		<div class="rounded-2xl border border-black/10 bg-white p-5 text-xs leading-5 text-black-600">
			<p class="cem-admin-eyebrow">Comment ça marche</p>
			<ol class="cem-admin-security-steps">
				<li>Vous vous connectez avec votre e-mail et votre mot de passe comme d’habitude.</li>
				<li>Si la MFA est activée, un second écran demande un code à 6 chiffres.</li>
				<li>
					Le code est généré par votre application d’authentification toutes les 30 secondes (hors
					connexion, aucune donnée n’est envoyée à un service tiers).
				</li>
				<li>
					En cas de perte du téléphone, un code de secours permet de se connecter une seule fois.
				</li>
			</ol>
		</div>
		<div class="rounded-2xl border border-black/10 bg-white p-5 text-xs leading-5 text-black-600">
			<p class="cem-admin-eyebrow">Applications compatibles</p>
			<p class="mt-2">
				Google Authenticator, Microsoft Authenticator, Authy, 1Password, Bitwarden, Apple Mots de
				passe… Toute application TOTP standard fonctionne.
			</p>
		</div>
	</aside>
</div>

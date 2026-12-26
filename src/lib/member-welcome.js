export const DEFAULT_WELCOME_SUBJECT =
	'Bienvenue — Vos identifiants de connexion Couleurs En Mosaïque';

export const DEFAULT_WELCOME_BODY = `Bonjour {{prenom}},

Votre compte a bien été créé sur Couleurs En Mosaïque.

Vous pouvez vous connecter avec votre adresse e-mail : {{email}}
Cliquez sur le bouton ci-dessous pour accéder à votre espace. Vous pourrez définir votre mot de passe plus tard.

À très bientôt,
L’atelier Couleurs En Mosaïque`;

export const WELCOME_VARIABLES = [
	{ key: '{{prenom}}', label: 'prénom' },
	{ key: '{{nom}}', label: 'nom' },
	{ key: '{{email}}', label: 'adresse e-mail' },
	{ key: '{{lien_connexion}}', label: 'lien de connexion' }
];

export function renderWelcomeText(template, variables = {}) {
	let output = String(template ?? '');
	const replacements = {
		'{{prenom}}': variables.firstName || variables.first_name || 'Madame, Monsieur',
		'{{prénom}}': variables.firstName || variables.first_name || 'Madame, Monsieur',
		'{{nom}}': variables.lastName || variables.last_name || '',
		'{{email}}': variables.email || '',
		'{{lien_connexion}}': variables.loginUrl || ''
	};
	for (const [token, value] of Object.entries(replacements)) {
		output = output.split(token).join(value);
	}
	return output.trim();
}

<?php
header('Content-Type: application/json; charset=utf-8');

if (!isset($_SERVER['REQUEST_METHOD']) || $_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['status' => 'error', 'message' => 'Méthode non autorisée.']);
    exit;
}

function get_post_field($key) {
    return isset($_POST[$key]) && is_string($_POST[$key]) ? trim($_POST[$key]) : '';
}

function sanitize_header_value($value) {
    return trim(preg_replace('/[\r\n]+/', ' ', $value));
}

$name = get_post_field('your-name');
$firstname = get_post_field('your-firstname');
$email = get_post_field('your-email');
$phone = get_post_field('your-phone');
$subject = get_post_field('your-subject');
$message = get_post_field('your-message');

if ($name === '' || $firstname === '' || $email === '' || $phone === '' || $subject === '' || $message === '') {
    http_response_code(422);
    echo json_encode(['status' => 'error', 'message' => 'Merci de remplir tous les champs obligatoires.']);
    exit;
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    http_response_code(422);
    echo json_encode(['status' => 'error', 'message' => "L'adresse e-mail n'est pas valide."]);
    exit;
}

if (strlen($message) > 10000) {
    http_response_code(422);
    echo json_encode(['status' => 'error', 'message' => 'Le message est trop long.']);
    exit;
}

$name = sanitize_header_value($name);
$firstname = sanitize_header_value($firstname);
$email = sanitize_header_value($email);
$phone = sanitize_header_value($phone);
$subject = sanitize_header_value($subject);

$to = 'contact@couleursenmosaique.fr';
$site_email = 'contact@couleursenmosaique.fr';
$mail_subject = '[Couleurs En Mosaïque] ' . $subject . ' - ' . $firstname . ' ' . $name;

$escape = function ($value) {
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
};

$admin_message = '<html><head><meta charset="utf-8"></head><body>'
    . '<p><strong>Nouveau message depuis le site Couleurs En Mosaïque</strong></p>'
    . '<p><strong>Nom :</strong> ' . $escape($name) . '</p>'
    . '<p><strong>Prénom :</strong> ' . $escape($firstname) . '</p>'
    . '<p><strong>E-mail :</strong> ' . $escape($email) . '</p>'
    . '<p><strong>Téléphone :</strong> ' . $escape($phone) . '</p>'
    . '<p><strong>Objet :</strong> ' . $escape($subject) . '</p>'
    . '<p><strong>Message :</strong></p>'
    . '<p>' . nl2br($escape($message)) . '</p>'
    . '</body></html>';

$headers = [
    'MIME-Version' => '1.0',
    'Content-Type' => 'text/html; charset=utf-8',
    'From' => 'Couleurs En Mosaïque <' . $site_email . '>',
    'Reply-To' => $email,
    'X-Mailer' => 'PHP/' . phpversion(),
];

$send_email = @mail($to, $mail_subject, $admin_message, $headers, '-f' . $site_email);

if (!$send_email) {
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => "Une erreur est survenue lors de l'envoi du message. Merci de réessayer ou de nous appeler au 06 52 24 15 73."]);
    exit;
}

$copy_message = 'Bonjour ' . $escape($firstname) . ',<br><br>'
    . 'Nous avons bien reçu votre message et vous répondrons dans les plus brefs délais.<br><br>'
    . '<strong>Votre message :</strong><br>'
    . nl2br($escape($message)) . '<br><br>'
    . 'Cordialement,<br><br>'
    . 'Couleurs En Mosaïque<br>'
    . 'Atelier de mosaïque sur Lille par Florence Sagnard<br>'
    . '103 rue Pasteur, 59110 La Madeleine<br>'
    . '06 52 24 15 73';

$headers_copy = [
    'MIME-Version' => '1.0',
    'Content-Type' => 'text/html; charset=utf-8',
    'From' => 'Couleurs En Mosaïque <' . $site_email . '>',
    'Reply-To' => $site_email,
    'X-Mailer' => 'PHP/' . phpversion(),
];

@mail($email, 'Votre message - Couleurs En Mosaïque', $copy_message, $headers_copy, '-f' . $site_email);

echo json_encode([
    'status' => 'success',
    'message' => 'Votre message a bien été envoyé. Nous vous répondrons dans les plus brefs délais.',
]);

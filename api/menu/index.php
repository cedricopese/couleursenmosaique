<?php
header('Content-Type: text/html; charset=utf-8');

$arrContextOptions = array(
    "ssl" => array(
        "verify_peer" => false,
        "verify_peer_name" => false,
    ),
);

$json = @file_get_contents('https://wp.couleursenmosaique.fr/wp-json/wp-api-menus/v2/menus/2', false, stream_context_create($arrContextOptions));
$obj = $json !== false ? json_decode($json) : null;

if (!$obj || empty($obj->items) || !is_array($obj->items)) {
    exit;
}

foreach ($obj->items as $item) {
    $url = isset($item->url) ? $item->url : '#';
    $title = isset($item->title) ? $item->title : '';

    // Les pages sont servies par ce site : on transforme les URL WordPress en chemins internes.
    if (preg_match('#^https?://wp\.couleursenmosaique\.fr(/.*)?$#i', $url, $matches)) {
        $url = isset($matches[1]) && $matches[1] !== '' ? $matches[1] : '/';
    }

    if ($url === '/' || $url === '') {
        $url = '/atelier';
    } elseif ($url !== '#') {
        $url = '/' . ltrim($url, '/');
        $url = rtrim($url, '/');
    }

    echo "<li><a href='" . htmlspecialchars($url, ENT_QUOTES, 'UTF-8') . "' data-navigo>" . $title . "</a></li>";
}

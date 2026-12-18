<?php
include_once('../../assets/lib/simple_html_dom.php');

$path = isset($_GET['path']) ? trim((string) $_GET['path'], '/') : 'atelier';
$encoded_path = rawurlencode($path);

$arrContextOptions = array(
    "ssl" => array(
        "verify_peer" => false,
        "verify_peer_name" => false,
    ),
);

header('Content-Type: application/json; charset=utf-8');

$json = @file_get_contents('https://wp.couleursenmosaique.fr/wp-json/wp/v2/pages?slug=' . $encoded_path . '&_embed', false, stream_context_create($arrContextOptions));
$obj = $json !== false ? json_decode($json) : null;

if (!is_array($obj) || empty($obj[0]) || !isset($obj[0]->id)) {
    http_response_code(404);
    echo json_encode(['error' => 'Page introuvable']);
    exit;
}

$data = $obj[0];

$thumbnail_source_url = "";

if (isset($data->_embedded->{'wp:featuredmedia'}[0]->source_url)) {
    $thumbnail_source_url = $data->_embedded->{'wp:featuredmedia'}[0]->source_url;
}

$page = array(
    'id' => $data->id,
    'title' => $data->title->rendered,
    'excerpt' => $data->excerpt->rendered,
    'content' => $data->content->rendered,
    'thumbnail' => $thumbnail_source_url,
    'slug' => $data->slug,
);

if ($path === 'contact' && !empty($page['content'])) {
    // Le formulaire est géré par le JavaScript du site (inc/footer.php).
    $html = str_get_html($page['content']);
    if ($html) {
        $form = $html->find('form', 0);
        if ($form) {
            $form->removeAttribute('action');
            $form->setAttribute('action', '');
        }
        $page['content'] = $html->__toString();
    }
}

echo json_encode($page);

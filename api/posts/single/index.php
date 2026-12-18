<?php
header('Content-Type: application/json; charset=utf-8');

$slug = isset($_GET['slug']) ? rawurlencode(trim((string) $_GET['slug'], '/')) : '';

$arrContextOptions = array(
    "ssl" => array(
        "verify_peer" => false,
        "verify_peer_name" => false,
    ),
);

$json = @file_get_contents('https://wp.couleursenmosaique.fr/wp-json/wp/v2/posts?slug=' . $slug . '&_embed', false, stream_context_create($arrContextOptions));
$obj = $json !== false ? json_decode($json) : null;

if (!is_array($obj) || empty($obj[0]) || !isset($obj[0]->id)) {
    http_response_code(404);
    echo json_encode(['error' => 'Article introuvable']);
    exit;
}

$data = $obj[0];

$thumbnail = '';
if (isset($data->_embedded->{'wp:featuredmedia'}[0]->source_url)) {
    $thumbnail = $data->_embedded->{'wp:featuredmedia'}[0]->source_url;
}

$next_post = '';
$previous_post = '';

$all_json = @file_get_contents('https://wp.couleursenmosaique.fr/wp-json/wp/v2/posts?per_page=100&_fields=slug', false, stream_context_create($arrContextOptions));
$all_posts = $all_json !== false ? json_decode($all_json) : null;

if (is_array($all_posts)) {
    $slugs = array();
    foreach ($all_posts as $item) {
        if (isset($item->slug)) {
            $slugs[] = $item->slug;
        }
    }
    $index = array_search($data->slug, $slugs, true);
    if ($index !== false) {
        if (isset($slugs[$index - 1])) {
            $previous_post = $slugs[$index - 1];
        }
        if (isset($slugs[$index + 1])) {
            $next_post = $slugs[$index + 1];
        }
    }
}

$post = array(
    'id' => $data->id,
    'title' => $data->title->rendered,
    'excerpt' => $data->excerpt->rendered,
    'content' => $data->content->rendered,
    'thumbnail' => $thumbnail,
    'slug' => $data->slug,
    'next_post' => $next_post,
    'previous_post' => $previous_post,
);

echo json_encode($post);

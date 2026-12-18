<?php
header('Content-Type: application/json; charset=utf-8');

$page = isset($_GET['page']) ? max(1, (int) $_GET['page']) : 1;
$per_page = 3;

$arrContextOptions = array(
    "ssl" => array(
        "verify_peer" => false,
        "verify_peer_name" => false,
    ),
);

$json = @file_get_contents('https://wp.couleursenmosaique.fr/wp-json/wp/v2/posts?per_page=' . $per_page . '&page=' . $page . '&_embed', false, stream_context_create($arrContextOptions));
$obj = $json !== false ? json_decode($json) : null;

$posts = array();

if (is_array($obj)) {
    foreach ($obj as $data) {
        $thumbnail = '';
        if (isset($data->_embedded->{'wp:featuredmedia'}[0]->source_url)) {
            $thumbnail = $data->_embedded->{'wp:featuredmedia'}[0]->source_url;
        }

        $posts[] = array(
            'id' => $data->id,
            'title' => $data->title->rendered,
            'excerpt' => $data->excerpt->rendered,
            'content' => $data->content->rendered,
            'thumbnail' => $thumbnail,
            'slug' => $data->slug,
        );
    }
}

$total_pages = 1;

if (isset($http_response_header) && is_array($http_response_header)) {
    foreach ($http_response_header as $header) {
        if (stripos($header, 'X-WP-TotalPages:') === 0) {
            $total_pages = max(1, (int) trim(substr($header, strlen('X-WP-TotalPages:'))));
            break;
        }
    }
}

$response = array(
    'page' => $page,
    'total_pages' => $total_pages,
    'posts' => $posts,
);

echo json_encode($response);

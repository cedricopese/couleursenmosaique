<?php 

$slug = isset($_GET['slug']) ? $_GET['slug'] : 1;

$arrContextOptions=array(
    "ssl"=>array(
        "verify_peer"=>false,
        "verify_peer_name"=>false,
    ),	
); 

$json = file_get_contents('https://wp.couleursenmosaique.fr/wp-json/wp/v2/posts?slug='.$slug.'&_embed', false, stream_context_create($arrContextOptions));
$obj = json_decode($json);

$data = $obj[0];

$post = array(
    'id' => $data->id,
    'title' => $data->title->rendered,
    'excerpt' => $data->excerpt->rendered,
    'content' => $data->content->rendered,
    'thumbnail' => $data->_embedded->{'wp:featuredmedia'}[0]->source_url,
    'slug' => $data->slug,
    // 'next_post' => is_null($data->next) ? "" : $data->next->slug,
    // 'previous_post' => is_null($data->previous) ? "" : $data->previous->slug,
);

echo json_encode($post);

// array_push($posts, $post);

// var_dump($http_response_header);

// }

// // var_dump( json_decode($obj[0]->_embedded)['wp:featuredmedia'][0]);
// // echo json_encode($obj);

// $response = array();

// // $x_wp_total_posts_array = explode(':',$http_response_header[11]);
// $x_wp_total_page_array = explode(':',$http_response_header[12]);

// // if($x_wp_total_posts_array[0]=='X-WP-Total') {
// // 	$response['total_posts'] = $x_wp_total_posts_array[1];
// // }

// if($x_wp_total_page_array[0]=='X-WP-TotalPages') {
// 	$response['total_pages'] = (int) $x_wp_total_page_array[1];
// }

// $response['page'] = $page;
// $response['posts'] = $posts;

// // print_r($response, true);
// echo json_encode($response);

// }
// get_posts (1);
// var_dump($obj[0]->content->rendered);

// var_dump($json);

// echo $response;
// (?<=class\=\")([\s]|\w+.-*)+
// (?<=class\=\")([\s]|\w+.-[^\"]*)+
// (?<=class\=\")[^\s\"]*|(wp(\-\w+)+)
?>

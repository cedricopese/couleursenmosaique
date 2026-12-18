<?php 
// require_once '../../../private/lib/simple_html_dom.php';

// function get_posts ($page) {



$page = isset($_GET['page']) ? (int) $_GET['page'] : 1;

// $page = $page ? $page : (isset($_GET['page']) ? (int) $_GET['page'] : $page);

// var_dump($page);
// $page = (isset($_GET['page']) ? (int) $_GET['page'] : $page);

// if(isset($_GET['page']) && $page == NULL){
//     $page = (int) $_GET['page'];
// } else {
//     $page = 1;
// }

$arrContextOptions=array(
    "ssl"=>array(
        "verify_peer"=>false,
        "verify_peer_name"=>false,
    ),	
); 



$json = file_get_contents('https://wp.couleursenmosaique.fr/wp-json/wp/v2/posts?&per_page=3&page=1&_embed', false, stream_context_create($arrContextOptions));
$obj = json_decode($json);

// var_dump($obj);
// $page_data = file_get_html($obj[0]->content->rendered);
// $page_title = $page_data->getElementByTagName('title')->innertext();
// $page_body = $page_data->getElementByTagName('body')->innertext();
$posts  = array();

foreach ($obj as $data){
    $post = array(
        'id' => $data->id,
        'title' => $data->title->rendered,
        'excerpt' => $data->excerpt->rendered,
        'content' => $data->content->rendered,
        'thumbnail' => $data->_embedded->{'wp:featuredmedia'}[0]->source_url, // !tester si l'attachement existe
        'slug' => $data->slug,
    );
    array_push($posts, $post);
}

// var_dump( json_decode($obj[0]->_embedded)['wp:featuredmedia'][0]);
// echo json_encode($obj);

$response = array();

// $x_wp_total_posts_array = explode(':',$http_response_header[11]);
$x_wp_total_page_array = explode(':',$http_response_header[10]);


// var_dump($http_response_header);
// if($x_wp_total_posts_array[0]=='X-WP-Total') {
// 	$response['total_posts'] = $x_wp_total_posts_array[1];
// }

if($x_wp_total_page_array[0]=='X-WP-TotalPages') {
	$response['total_pages'] = (int) $x_wp_total_page_array[1];
}

$response['page'] = $page;
$response['posts'] = $posts;

// print_r($response, true);
echo json_encode($response);

// }
// get_posts (1);
// var_dump($obj[0]->content->rendered);

// var_dump($json);

// echo $response;
// (?<=class\=\")([\s]|\w+.-*)+
// (?<=class\=\")([\s]|\w+.-[^\"]*)+
// (?<=class\=\")[^\s\"]*|(wp(\-\w+)+)

// (?<=validation\.NewError\(\")(\w+)|(?<=", ")([A-Za-z0-9\s\w\(\)\.\\\']+)
?>

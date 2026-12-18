<?php

$current_token = "";

if(isset($_POST["token"])){

	$current_token	= $_POST["token"];
	create_post($current_token);
}

function create_post($token){

	// $username = 'admin';
	// $password = 'admin';
	// $rest_api_url = "https://chretiensdemarcq.fr/wp-json/jwt-auth/v1/token";
	$rest_api_url = "https://chretiensdemarcq.fr/wp-json/wp/v2/posts";

	$data_string = json_encode([
        'title' => "Super Title",
        'content' => "<div style='backgroud-color:red;'><h1>The Best is now!</h1></div>",
        'status' => 'publish',
        'type' => 'post',
        'author' => 1,
        'comment_status' => 'closed',
	]);


	$ch = curl_init();
	curl_setopt($ch, CURLOPT_URL, $rest_api_url);

	curl_setopt($ch, CURLOPT_POST, 1);
	curl_setopt($ch, CURLOPT_POSTFIELDS, $data_string);

	curl_setopt($ch, CURLOPT_HTTPHEADER, [
	    'Content-Type: application/json',
	    'Content-Length: ' . strlen($data_string),
	    'Authorization: Bearer ' .$token,
	]);
	curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
	curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);

	$result = curl_exec($ch);

	curl_close($ch);

	if ($result) {
	    // ...
	} else {
	    // ...
	}

}


function createPage($title, $src)
{
    echo "Creating $title";
    $content = file_get_contents(__DIR__ . '/vanilla/' . $src); // just loading the html from another file. html is safe/clean
    $content = updateMediaUrls($content); // updating media (images etc) urls to proper path. quite irrelevant.

    $array = array(
        'post_tile' => $title,
        'post_content' => $content,
        'post_status' => 'publish',
        'post_type' => 'page',
        'post_author' => 1,
        'comment_status' => 'closed',
    );
    $page = wp_insert_post($array);
    return $page;

}


?>
	
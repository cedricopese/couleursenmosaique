<?php
	// Initialize URL to the variable
	$request_uri_dir = "$_SERVER[REQUEST_URI]";
	
	// Use parse_url() function to parse the URL
	// and return an associative array which
	// contains its various components
	$url_components = parse_url($request_uri_dir);

	// Use parse_str() function to parse the
	// string passed via URL
	parse_str($url_components['query'], $params);

	$request_page = array_pop(explode("/",$params['url']));

	// echo "{$_SERVER['DOCUMENT_ROOT']}/pages".$params['directory'].$params['page'].".php";


	// if($params['url']=="/home"){
	// 	$page_data = "<html><head><title>Home</title></head><body>Home</body>";
	// 	echo $page_data;
	// } else {
		$page_data = readfile("{$_SERVER['DOCUMENT_ROOT']}/pages".$params['url']."/".$request_page.".php");	
	// }
?>
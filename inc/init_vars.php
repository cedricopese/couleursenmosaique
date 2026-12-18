<?php

	$arrContextOptions = array(
	 "ssl"=>array(
	  "verify_peer"=>false,
	  "verify_peer_name"=>false,
	 ),	
	);


	$host = (isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on' ? "https" : "http") . "://$_SERVER[HTTP_HOST]"."/";
	$menu = file_get_contents($host.'api/menu', false, stream_context_create($arrContextOptions));
	$page_title ="";
	$version = rand(1,100000);
?>
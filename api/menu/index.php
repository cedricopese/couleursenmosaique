<?php 
require_once '../../../private/lib/simple_html_dom.php';

$arrContextOptions=array(
    "ssl"=>array(
        "verify_peer"=>false,
        "verify_peer_name"=>false,
    ),	
); 


$json = file_get_contents('https://wp.couleursenmosaique.fr/wp-json/wp-api-menus/v2/menus/2', false, stream_context_create($arrContextOptions));
$obj = json_decode($json);

// var_dump($json);
// var_dump($obj->items[0]->title);
// Html du menu
// $html = $obj[0]->content->rendered;
$html = "";

for ($x = 0; $x <= (count($obj->items) - 1); $x++) {
    $url = $obj->items[$x]->url;

    if($url == "https://wp.couleursenmosaique.fr/"){
        $url = "/atelier";
    }

    // $url = str_replace('https://wp.couleursenmosaique.fr', '', $url);
    echo "<li><a href='".$url."' data-navigo>".$obj->items[$x]->title."</a></li>";
}

// Tags acceptés
// $html = strip_tags($html, '<ul><li><a><div>');

// Nettoyage des tags et elements non désirés du menu
// $html = str_replace("wp-block-navigation-item__content", "", $html);
// $html = str_replace("wp-block-navigation__submenu-container", "", $html);
// $html = preg_replace('/class\=\"(.*?)\"/', '', $html);
// $html = preg_replace('/\<li\sclass\=\"(\s([a-z]+((-*)|(_*)?))*)*\"\>/', '<li>', $html);
// $html = preg_replace('/\<a\s/', '<a data-navigo ', $html);
// $html = preg_replace('/\<div.*\<\/div\>/', '', $html);

// echo $html;
//class\=\"(.*?)\"
?>
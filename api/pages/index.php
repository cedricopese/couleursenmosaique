<?php 
include_once('../../assets/lib/simple_html_dom.php');

$path = isset($_GET['path']) ? $_GET['path'] : 1;

$arrContextOptions=array(
    "ssl"=>array(
        "verify_peer"=>false,
        "verify_peer_name"=>false,
    ),  
); 



$json = file_get_contents('https://wp.couleursenmosaique.fr/wp-json/wp/v2/pages?slug='.$path.'&_embed', false, stream_context_create($arrContextOptions));
$obj = json_decode($json);

$data = $obj[0];

$thumbnail_source_url = "";

if(isset($data->_embedded->{'wp:featuredmedia'}[0]->source_url)){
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

if($path=='contact'){
    // $page['title'] = 'CoNtAcT';


// echo "<pre>".htmlentities(print_r($page['content'], true))."</pre>";


// get DOM from URL or file
$html = str_get_html($page['content']);


$form = $html->find('form')[0];
// // remove all image
$action = $form->getAttribute('action');
// $action_link = 'https://wp.couleursenmosaique.fr'.$action;
$action_link = '/assets/lib/mail.php';

$script = '<script>

               $(document).ready(function() {
                console.log("SUBMITING");
                   $("form").on("submit", function(){
                    console.log("SUBMITING");

                       var form = $(this);
                            $.ajax({
                                url: "'.$action_link.'",
                                method: form.attr("method"),
                                data: form.serialize(),
                                success: function(result){
                                    console.log(result);
                                    if (result == "success"){

                                    } else {
                                    }
                                }
                            });

                        // Prevents default
                        return false;   
                      });
                });
            </script>';

$form->removeAttribute('action');
$form->setAttribute('action','');
// dump contents
// echo "<pre>".htmlentities(print_r($html->__toString().$script, true))."</pre>";
// echo "<pre>".htmlentities(print_r($page['content'], true))."</pre>";
// echo $html;
$page['content'] = $html->__toString().$script;
}
echo json_encode($page);
?>
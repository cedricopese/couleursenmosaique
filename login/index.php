<?php 

// function jwt_request($token, $post) {

//     header('Content-Type: application/json'); // Specify the type of data
//     $ch = curl_init('https://APPURL.com/api/json.php'); // Initialise cURL
//     $post = json_encode($post); // Encode the data array into a JSON string
//     $authorization = "Authorization: Bearer ".$token; // Prepare the authorisation token
//     curl_setopt($ch, CURLOPT_HTTPHEADER, array('Content-Type: application/json' , $authorization )); // Inject the token into the header
//     curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
//     curl_setopt($ch, CURLOPT_POST, 1); // Specify the request method as POST
//     curl_setopt($ch, CURLOPT_POSTFIELDS, $post); // Set the posted fields
//     curl_setopt($ch, CURLOPT_FOLLOWLOCATION, 1); // This will follow any redirects
//     $result = curl_exec($ch); // Execute the cURL statement
//     curl_close($ch); // Close the cURL connection
//     return json_decode($result); // Return the received data

// }

// $url = 'https://chretiensdemarcq.fr/wp-json/jwt-auth/v1/token';
// $data = array('username' => 'cedric', 'password' => 'zuvsekhb');

// // // use key 'http' even if you send the request to https://...
// $options = array(
//     'http' => array(
//         'header'  => "Content-type: application/x-www-form-urlencoded\r\n",
//         'method'  => 'POST',
//         'content' => http_build_query($data)
//     ),
//     "ssl"=>array(
// 	  "verify_peer"=>false,
// 	  "verify_peer_name"=>false,
// 	 ),
// );
// $context = stream_context_create($options);
// $result = file_get_contents($url, false, $context);


// // $clean = explode("{", $result);

// // $jwt_response = "{".$clean[1];

// // $jwt_response = json_decode($jwt_response);
// var_dump($result);

// echo "<pre>".$jwt_response."</pre>";

// echo "<script>localStorage.setItem('token', '$jwt_response->token');</script>";

// require __DIR__ . '/../vendor/autoload.php';
// use GuzzleHttp\Client;
// use GuzzleHttp\RequestOptions;



// if(isset($_POST["username"]) && isset($_POST["password"])){

// $username = $_POST["username"];
// $password = $_POST["password"];

// $token = 'your_token';

// $httpClient = new Client(['verify' => false]);

// $response = $httpClient->post(
//     'https://chretiensdemarcq.fr/wp-json/jwt-auth/v1/token', [
//     'headers' => ['Content-Type' => 'application/json',
//     	// 'Authorization' => 'Bearer 1'
//  		],
//     'body' => json_encode([
//         'username' => $username,
//         'password' => $password
//     ])
// ]);

// echo "<pre>";
// print_r($response->getBody()->getContents());
// echo "</pre>";

// };

// function jwt_request($token, $post) {

// 	// header('Content-Type: application/json'); // Specify the type of data
// 	$ch = curl_init('https://chretiensdemarcq.fr/wp-json/jwt-auth/v1/token'); // Initialise cURL
// 	$post = json_encode($post); // Encode the data array into a JSON string
// 	// $authorization = "Authorization: Bearer 1"; // Prepare the authorisation token
// 	// curl_setopt($ch, CURLOPT_HTTPHEADER, array('Content-Type: application/json' , $authorization )); // Inject the token into the header
// 	// curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
// 	// curl_setopt($ch, CURLOPT_POST, 1); // Specify the request method as POST
// 	// curl_setopt($ch, CURLOPT_POSTFIELDS, $post); // Set the posted fields
// 	// curl_setopt($ch, CURLOPT_FOLLOWLOCATION, 1); // This will follow any redirects
// 	$result = curl_exec($ch); // Execute the cURL statement
// 	curl_close($ch); // Close the cURL connection
// 	return json_decode($result); // Return the received data
// }

// $test = jwt_request('1', array('username' => 'cedric', 'password' => 'zuvsekhb'));

// var_dump($test);
$current_token = "";


function login_jwt($post, $token) {
	$ch = curl_init();
	$post = json_encode($post);
	echo $token;
	try {
		curl_setopt($ch, CURLOPT_URL, "https://chretiensdemarcq.fr/wp-json/jwt-auth/v1/token");
		curl_setopt($ch, CURLOPT_HEADER, false);
		$authorization = "Authorization: Bearer ".$token; // Prepare the authorisation token
		curl_setopt($ch, CURLOPT_HTTPHEADER, array('Content-Type: application/json', $authorization)); // Inject the token into the header
		curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
		curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 5);   
		curl_setopt($ch, CURLOPT_TIMEOUT, 5);         
		curl_setopt($ch, CURLOPT_POSTFIELDS, $post); // Set the posted fields
		curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
		curl_setopt($ch, CURLOPT_MAXREDIRS, 2);
		curl_setopt($ch, CURLOPT_POST, 1); // Specify the request method as POST
		// curl_setopt($ch, CURLOPT_NOBODY, true);
		curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
		
		$response = curl_exec($ch);
		
	    if (curl_errno($ch)) {
			echo curl_error($ch);
			die();
		}
		
		$http_code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
		if($http_code == intval(200)){
			// echo "Ressource valide";

			

		}
		else{
			echo "Ressource introuvable : " . $http_code;
		}
	} catch (\Throwable $th) {
		throw $th;
	} finally {
		curl_close($ch);
		return $response;
	}
}



if(isset($_POST["username"]) && isset($_POST["password"])){

	$username = $_POST["username"];
	$password = $_POST["password"];
	$token = "";

	if(isset($_POST["token"])){
		$token = $_POST["token"];
	}

	$data = array('username' => $username, 'password' => $password);

	$response = json_decode(login_jwt($data, $token));
	$current_token = $response->token;

	echo "<pre>";
	echo json_encode($response);
	echo "</pre>";
};


function create_post($token){

	// $username = 'admin';
	// $password = 'admin';
	// $rest_api_url = "https://chretiensdemarcq.fr/wp-json/jwt-auth/v1/token";
	$rest_api_url = "https://chretiensdemarcq.fr/wp-json/wp/v2/posts";

	$data_string = json_encode([
	    'title'    => 'My title',
	    'content'  => 'My content',
	    'status'   => 'publish',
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

?>
<!DOCTYPE html>
<html>
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<title></title>

	<?php
		if($current_token != ""){
			echo "<script>localStorage.setItem('token', `$current_token`)</script>";
		}
	?>

	<script type="text/javascript">
		window.addEventListener('load', ()=>{
			const token = localStorage.getItem("token");
			document.querySelector("#token").value = token;
		})
	</script>
		
</head>
<body>
<h1>Login</h1>

<form method="post">
<input type="text" name="username" placeholder="Username" value="cedric">
<input type="password" name="password" placeholder="Password" value="zuvsekhb">
<input id="token" type="text" name="token">
<input type="submit">
</form>

<h1>Create Post</h1>

<form method="post">
<input id="token" type="text" name="token">
<input type="submit">
</form>
</body>
</html>

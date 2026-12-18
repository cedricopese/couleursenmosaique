<?php

$current_token = "";

?>
<!DOCTYPE html>
<html>
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<title></title>

	<script type="text/javascript">
		window.addEventListener('load', ()=>{
			const token = localStorage.getItem("token");
			document.querySelector("#token").value = token;
		})
	</script>
		
</head>
<body>

<h1>Create Post</h1>

<form method="post" action="/post/create/index.php">
<input id="token" type="text" name="token">
<input type="submit">
</form>
</body>
</html>
	
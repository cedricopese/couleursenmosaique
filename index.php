<?php

	require __DIR__ . '/vendor/autoload.php';

	$router = new \Bramus\Router\Router();

	$router->get('/blog', function() { 
		require_once 'inc/init_vars.php';
		
		$page_title = "Blog";
		// $page = (object) array('title' => $page_title);
		require_once 'inc/header.php';
		
		$page = 1;

		if(isset($_GET['page'])){
			$page = (int) $_GET['page'];
		}

		$p = json_decode(file_get_contents($host.'api/posts?page='.$page, false, stream_context_create($arrContextOptions)));
		
		


		?>

		<ul>
		<?php foreach( $p->posts as $post ){ ?>
			<li><a href="/blog/<?php echo $post->slug; ?>" data-navigo><?php echo $post->title; ?></a></li>
		<?php } ?>
		</ul>
		<ul class="pagination">
		<?php for ($i=0; $i < $p->total_pages; $i++) { ?>
			<li><a href="/blog?page=<?php echo ($i+1); ?>" data-navigo><?php echo ($i+1); ?></a></li>
		<?php } ?>

		</ul>

		<?php

		require_once 'inc/footer.php';
	});

	$router->get('/blog(/[a-z0-9_-]+)?',
		function($slug = null) {
			require_once 'inc/init_vars.php';

			$post = json_decode(file_get_contents($host.'api/posts/single?slug='.$slug, false, stream_context_create($arrContextOptions)));
			$page_title = $post->title;

			// $page = (object) array('title' => $page_title);

			$content = "<h1>".$post->title."</h1>";
			$content .= $post->content;

			require_once 'inc/header.php';
			echo $content;

			?>
			<ul>
				<li><a href="/blog/<?php echo $post->next_post; ?>" data-navigo>Next</a></li>
				<li><a href="/blog/<?php echo $post->previous_post; ?>" data-navigo>Prev</a></li>
			</ul>
			<?php
			require_once 'inc/footer.php';
		}
	);

	$router->get('category(/[a-z0-9_-]+)?', function() {
		echo "Categories";
	});

	$router->get('author(/[a-z0-9_-]+)?', function() {
		echo "Auteurs";
	});
	
	$router->get('/', function($path = null) { 
		require_once 'inc/init_vars.php';
		
			
			$page = json_decode(file_get_contents($host.'api/pages?path=atelier', false, stream_context_create($arrContextOptions)));
			$page_title = $page->title;
			$content = "<h1>".$page->title."</h1>";
			$content .= $page->content;

		require_once 'inc/header.php';

			echo $content;

		require_once 'inc/footer.php';
	});

	$router->get('(.*)', function($path = null) { 
		require_once 'inc/init_vars.php';
			
			$page = json_decode(file_get_contents($host.'api/pages?path='.$path, false, stream_context_create($arrContextOptions)));

			$page_title = $page->title;
			$content = "<h1>".$page->title."</h1>";
			$content .= $page->content;

		require_once 'inc/header.php';

			echo $content;

		require_once 'inc/footer.php';
	});

	$router->run();

?>
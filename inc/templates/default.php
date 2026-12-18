<!DOCTYPE html>
<html>
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<script src="<?php echo $host ?>assets/js/navigo/navigo.min.js"></script>
	<script src="<?php echo $host ?>assets/js/anime/anime.min.js"></script>
	<script src="<?php echo $host ?>assets/js/splide-4.1.3/dist/js/splide.min.js"></script>
	<script src="<?php echo $host ?>assets/js/splide-extension-grid-master/dist/js/splide-extension-grid.min.js"></script>
	<link href="<?php echo $host ?>assets/js/splide-4.1.3/dist/css/splide.min.css" rel="stylesheet">
	<link href="<?php echo $host ?>style.css" rel="stylesheet">
	<title></title>
</head>
<body>

<header>
	<ul>
		<?php print_r($menu); ?>
	</ul>
</header>

<main>
	<?php echo $content; ?>
</main>

<footer>
	© Catholic !
</footer>

<script type="text/javascript">

		const router = new Navigo("/")
		router
			.on("/", (match) => { })
			.on("/actualites", (match) => {
				loadPosts(match.params?.page)
			})
			.on("/infos-pratiques", (match) => { })
		
		window.addEventListener("load", () => {
			router.updatePageLinks()
		});

		let loadPosts = function (page = 1, template) {
			fetch("<?php echo $host ?>api/posts?page="+page)
			.then((response) => response.text())
			.then((json) => {

				json = JSON.parse(json)

				let main_element = document.querySelector('body > header + main')
				// let posts_list = "";
				main_element.innerHTML = "";
				let ul = document.createElement('ul')

				for (let post of json.posts) {
					let li = document.createElement('li')
					let a = document.createElement('a')
					a.href = "/actualites/"+post.slug
					a.setAttribute("data-navigo", "")

					a.innerHTML = post.title

					li.appendChild(a)
					ul.appendChild(li)
				}

				main_element.appendChild(ul)
				
				let pagination_element = document.querySelector('main .pagination')

				if(pagination_element === null){
					console.log('Pagination dont exist !')
					pagination_element = createPagination(json.total_pages)
					main_element.appendChild(pagination_element)
				} 

				router.updatePageLinks()

			})
			.catch((error) => {
				console.warn(error)
			});
		}

		let createPagination = function (total_pages) {
			let ul = document.createElement('ul')
			ul.classList.add('pagination')

			for (var i = 0; i < total_pages; i++) {

				let li= document.createElement("li")
				let a = document.createElement("a")
				let content = document.createTextNode(i+1)
				a.appendChild(content)

				a.href = "/actualites?page="+(i+1)
				a.setAttribute("data-navigo", "")

				li.appendChild(a)
				ul.appendChild(li)
			}

			return ul;
		}

</script>

</body>
</html>
</main>

<footer>
	<p>© 2024 Couleurs En Mosaïque | Ateliers de mosaïque sur Lille par <span class="site-author"><a href="/florence-sagnard">Florence Sagnard</a></span> | 103 rue Pasteur, 59110 La Madeleine | Réservation au 06 52 24 15 73</p>
	<!-- <div class="site-creator"><a href="https://attractives.design" target="_blank">attractives</a></div> -->
</footer>
<!-- </page-container> -->

<div class="background-objects">
	<div id="object-1" class="objects"></div>
	<div id="object-2" class="objects"></div>
	<div id="object-3" class="objects"></div>
	<div id="object-4" class="objects"></div>
</div>

<!-- </div>
        </div>
      </div>
      <div class="container--hitbox"></div>
  </div>

</page-container>

<div class="controls" style="display:none">
    <h2 class="controls__title">Duration</h2>
    <span class="controls__duration">1000ms</span>
    <input type="range" name="points" step="100" value="1000" min="0" max="3000">
    <h2 class="controls__title">Easing</h2>
    <div class="controls__radio">
      <input type="radio" id="easeOutQuint" name="drone" value="cubic-bezier(0.23, 1, 0.32, 1)" checked>
      <label for="easeOutQuint">EaseOutQuint</label>
    </div>
    <div class="controls__radio">
      <input type="radio" id="easeOutSinc" name="drone" value="cubic-bezier(0.39, 0.575, 0.565, 1)">
      <label for="easeOutSinc">EaseOutSine</label>
    </div>
    <div class="controls__radio">
      <input type="radio" id="easeOutCubic" name="drone" value="cubic-bezier(0.215, 0.61, 0.355, 1)">
      <label for="easeOutCubic">EaseOutCubic</label>
    </div>
    <div class="controls__radio">
      <input type="radio" id="easeOutCirc" name="drone" value="cubic-bezier(0.075, 0.82, 0.165, 1)">
      <label for="easeOutCirc">EaseOutCirc</label>
    </div>


    <div class="controls__radio">
      <input type="radio" id="easeOutQuad" name="drone" value="cubic-bezier(0.25, 0.46, 0.45, 0.94)">
      <label for="easeOutQuad">EaseOutQuad</label>
    </div>
    <div class="controls__radio">
      <input type="radio" id="easeOutBack" name="drone" value="cubic-bezier(0.175, 0.885, 0.32, 1.275)">
      <label for="easeOutBack">EaseOutBack</label>
    </div>
    <div class="controls__radio">
      <input type="radio" id="easeOutQuart" name="drone" value="cubic-bezier(0.165, 0.84, 0.44, 1)">
      <label for="easeOutQuart">EaseOutQuart</label>
    </div>
    <div class="controls__radio">
      <input type="radio" id="easeOutExpo" name="drone" value="cubic-bezier(0.19, 1, 0.22, 1)">
      <label for="easeOutExpo">EaseOutExpo</label>
    </div>
  </div> -->


<script type="text/javascript">

		const router = new Navigo("/")
		router
			.on("/", (match) => { 
				let main_element = document.querySelector('page-container > main')
				main_element.innerHTML = "/";
			})
			.on("/blog", (match) => {
				loadPosts(match.params?.page)
			})
			.on("/blog/:slug", (match) => {
				loadPost(match.data?.slug)
			})
			.on("*", (match) => {
				let path = match.url //.split('/').pop()
				loadPage(path)
				window.scrollTo(0,0);
				// smoothScroll({yPos: 0, easing: 'easeOutQuad', duration: 2000});
			})
		
		window.addEventListener("load", () => {
			router.updatePageLinks()
			// scroll._handleResize();
		});

		let loadPage = function (path){

			fetch("<?php echo $host ?>api/pages?path="+path)
			.then((response) => response.text())
			.then((json) => {
				// console.log(json)
				let page = JSON.parse(json)

				let main_element = document.querySelector('body > main')
				let title_element = document.querySelector('title')

				title_element.innerHTML = page.title;
				main_element.innerHTML = "";

				main_element.innerHTML = "<h1>" + page.title + "</h1>"
				main_element.innerHTML += page.content

				router.updatePageLinks()
				// scroll._handleResize();


				// 

				if(path=="contact"){
					// console.log('CONTACT!')
					// let form = document.querySelector('form');
					// [...form.attributes].forEach(attr => form.removeAttribute(attr.name));
				}
			})
			.catch((error) => {
				console.warn(error)
			});
		}

		let loadPost = function (slug){
			fetch("<?php echo $host ?>api/posts/single?slug="+slug)
			.then((response) => response.text())
			.then((json) => {

				let post = JSON.parse(json)
				
				let title_element = document.querySelector('title')
				title_element.innerHTML = post.title;

				let main_element = document.querySelector('body > main')
				main_element.innerHTML = "";

				main_element.innerHTML = post.title
				main_element.innerHTML += post.content

				let ul = document.createElement('ul')
				let next = document.createElement('li')
				let prev = document.createElement('li')
				let next_link = document.createElement('a')
				let prev_link = document.createElement('a')

				next_link.href = "/blog/"+post.next_post
				next_link.setAttribute("data-navigo", "")
				next_link.innerHTML = "Next"

				prev_link.href = "/blog/"+post.previous_post
				prev_link.setAttribute("data-navigo", "")
				prev_link.innerHTML = "Prev"

				if(post.next_post!==""){
					next.appendChild(next_link)
					ul.appendChild(next)
				}
				if(post.previous_post!==""){
					prev.appendChild(prev_link)
					ul.appendChild(prev)
				}


				main_element.appendChild(ul)

				router.updatePageLinks()

				// scroll._handleResize();

			})
			.catch((error) => {
				console.warn(error)
			});
		}

		let loadPosts = function (page = 1, template) {
			fetch("<?php echo $host ?>api/posts?page="+page)
			.then((response) => response.text())
			.then((json) => {

				json = JSON.parse(json)
				let title_element = document.querySelector('title')
				title_element.innerHTML = "Blog";

				let main_element = document.querySelector('body > main')
				// let posts_list = "";
				main_element.innerHTML = "";
				let ul = document.createElement('ul')

				for (let post of json.posts) {
					let li = document.createElement('li')
					let a = document.createElement('a')
					a.href = "/blog/"+post.slug
					a.setAttribute("data-navigo", "")

					a.innerHTML = post.title

					li.appendChild(a)
					ul.appendChild(li)
				}

				main_element.appendChild(ul)

				let pagination_element = document.querySelector('main .pagination')

				if(pagination_element === null){
					// console.log('Pagination dont exist !')
					pagination_element = createPagination(json.total_pages)
					main_element.appendChild(pagination_element)
				} 

				router.updatePageLinks()
				// scroll._handleResize();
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

				a.href = "/blog?page="+(i+1)
				a.setAttribute("data-navigo", "")

				li.appendChild(a)
				ul.appendChild(li)
			}

			return ul;
		}

</script>

<script>


	// gsap.to(".site-logo", { rotation: 27, x: 100, duration: 1 });
	// gsap.registerPlugin(ScrollTrigger) 

	// let site_logo = document.querySelector('.site-logo')
	// let site_menu = document.querySelector('.site-menu')

	// gsap.to(site_logo, {
	//     scrollTrigger: site_logo, // start the animation when ".box" enters the viewport (once)
	//     { rotation: 27, x: 100, duration: 1 }
	// });

	// site_logo.addEventListener("click", (event) => {
  	// 	site_menu.classList.toggle('show');
	// });


	// ScrollTrigger.create({
	//     trigger: site_logo,
	//     start: 'top top',
	//     endTrigger: 'header',
	//     end: 'bottom 50%+=100px',
	//     onToggle: (self) => console.log('toggled, isActive:', self.isActive),
	//     onUpdate: (self) => {
	//         console.log(
	//             'progress:',
	//             self.progress.toFixed(3),
	//             'direction:',
	//             self.direction,
	//             'velocity',
	//             self.getVelocity()
	//         );
	//     }
	// });
	


// let tl = gsap.timeline({
//     // yes, we can add it to an entire timeline!
//     scrollTrigger: {
//         trigger: 'header',
//         pin: true, // pin the trigger element while active
//         start: 'top top', // when the top of the trigger hits the top of the viewport
//         end: '+=500', // end after scrolling 500px beyond the start
//         scrub: 1, // smooth scrubbing, takes 1 second to "catch up" to the scrollbar
//         snap: {
//             snapTo: 'labels', // snap to the closest label in the timeline
//             duration: { min: 0.2, max: 3 }, // the snap animation should be at least 0.2 seconds, but no more than 3 seconds (determined by velocity)
//             delay: 0.2, // wait 0.2 seconds from the last scroll event before doing the snapping
//             ease: 'power1.inOut' // the ease of the snap animation ("power3" by default)
//         }
//     }
// });

// add animations and labels to the timeline
// tl.addLabel('start')
//     .from('.box p', { scale: 0.3, rotation: 45, autoAlpha: 0 })
//     .addLabel('color')
//     .from('.box', { backgroundColor: '#28a92b' })
//     .addLabel('spin')
//     .to('.box', { rotation: 360 })
//     .addLabel('end');

</script>

<script type="text/javascript">
	// let images = document.querySelectorAll('main .wp-block-group img');

	// console.log(images[0].src)
</script>

<script type="module">
// import Lightbox from './assets/js/photoswipe/photoswipe-lightbox.esm.js';
// const lightbox = new Lightbox({
//   gallery: '#my-gallery',
//   children: 'a',
//   pswpModule: () => import('./assets/js/photoswipe/photoswipe.esm.js')
// });
// lightbox.init();
</script>

<!-- <script src="assets/js/simple-parallax/simpleParallax.js"></script>
<script type="text/javascript">

	var image1 = document.getElementsByClassName('background-objects');
	// var image2 = document.querySelectorAll('.objects');
		new simpleParallax(image1, {
		delay: 1,
		transition: 'cubic-bezier(0,0,0,1)'
	});


</script> -->
</body>
</html>
	import { getTranslateValues } from '../../assets/js/scripts.js'
	
	export function init_nav () {
		console.log('NAV !!!')
		let menu_wrapper = document.getElementById("menu_wrapper");
		let titles_list = menu_wrapper.getElementsByClassName('title');
		// let services_list = menu_wrapper.getElementsByClassName('services_title');
		// let close_creations = document.getElementById("close_creations");

		let services_id = document.getElementById("services");
		let services_list = services_id.getElementsByTagName('h4');
		
		function add_hovered(){
			for(let i=0; i < titles_list.length; i++){
				titles_list[i].classList.add('not_hovered')
			}
		}

		function remove_hovered(){
			for(let i=0; i < titles_list.length; i++){
				titles_list[i].classList.remove('not_hovered')
			}
		}

		let active_menu = null;
		let active_service = null;

		var services_divs = Array.prototype.filter.call(services_list, function(service){

			service.onclick = function(){

				// Si different bouton
				if(active_service !== this){
					this.classList.add('active-service')
					active_service?.classList.remove('active-service')
					active_service = this
				} 

				// Si même bouton
				else if(active_service == this){
					this.classList.remove('active-service')
					active_service = null
					// remove_hovered()
				}
			}
		});


		var titles_divs = Array.prototype.filter.call(titles_list, function(title){

			title.onclick = function(){

				// Si different bouton
				if(active_menu !== this){
					this.classList.add('active')
					active_menu?.classList.remove('active')
					active_menu = this
				} 

				// Si même bouton
				else if(active_menu == this){
					this.classList.remove('active')
					active_menu = null
					remove_hovered()
				}

				active_service?.classList.remove('active-service')
				services_id.classList.remove('show_service')
				active_service = null
			}

			title.onmouseover = function() {
				
				if(active_menu == null) {
					add_hovered()
					this.classList.remove('not_hovered')
				}

			}

			title.onmouseleave = function() {

				if(active_menu == null) {
					remove_hovered()
				}
			}
		});
	}



	export function services_nav () {
		let service_id = document.getElementById('services')
		let services_links = service_id.getElementsByTagName('a');
		Array.prototype.filter.call(services_links, function(service){
			service.onclick = function(){
				console.log('YES !')
				service_id.classList.add('show_service')
			}
		})
	}




export function init_splides (){
	var splide_creations = new Splide( '.splide_creations', {
		type   : 'slide',
		drag   : 'free',
		snap   : true,
		perPage: 3,
		gap : '10px',
		width : '100%',
		fixedWidth : '70%',
		focus    : 'center',
		ease : 'cubic-bezier(0.190, 1.000, 0.220, 1.000)',
		// speed : 500,
		speed : 1250,
		pagination : false,
		arrows : true,
		updateOnMove : true,
		releaseWheel : true,
		wheel : true,
		// heightRatio : 1.0,
	});



	splide_creations.mount()

	let splides = document.getElementsByClassName('splide__slide');
	let splides_list = document.getElementsByClassName('splide__list');

	var splides_divs = Array.prototype.filter.call(splides, function(splide_slide){

		splide_slide.onmouseover = function () {

			var list = Array.prototype.filter.call(splides_list, function(splide_list){
				const {x, y, z} = getTranslateValues(splide_list)
				
				let str = "translateX(calc("+x+"px - 25vw))"
				// console.log(x, str)
				// splide_list.style.transform = str;

				// console.log(splide_list.style.transform)
				console.log(splide_slide.style.width)
			})

		}

		splide_slide.onmouseleave = function () {
			var list = Array.prototype.filter.call(splides_list, function(splide_list){
				const {x, y, z} = getTranslateValues(splide_list)
				
				let str = "translateX(calc("+x+"px + 25vw))"
				// console.log(x, str)
				// splide_list.style.transform = str;

				// console.log(splide_list.style.transform)	
			})
		}

	});


	let splide_grid = new Splide( '.splide_clients', {
		ease : 'cubic-bezier(0.190, 1.000, 0.220, 1.000)',
		// speed : 500,
		speed : 1250,
		// width : '95%',
		pagination : false,
		arrows : false,
		updateOnMove : true,
		releaseWheel : true,
		wheel : true,
		// cover : true,
		grid: {
				rows: 3,
				cols: 3,
				gap : {
					// row: '2vh',
					// col: '2vw',
				},
			},
		mediaQuery : 'min',
		breakpoints: {
			// 1280: {
			// 	grid: {
			// 		rows: 3,
			// 		cols: 6,
			// 	},
			// },
			// 1024: {
			// 	grid: {
			// 		rows: 2,
			// 		cols: 4,
			// 	},
			// },
			// 830: {
			// 	grid: {
			// 		rows: 2,
			// 		cols: 4,
			// 	},
			// },
			// 600: {
			// 	grid: {
			// 				rows: 2,
			// 				cols: 4
			// 	},
			// },
			// 500: {
			// 	grid: {
			// 				rows: 2,
			// 				cols: 4
			// 	},
			// },
			320: {
				grid: {
							rows: 4,
							cols: 3
				},
			},
			375: {
				grid: {
							rows: 5,
							cols: 3
				},
			},
			414: {
				grid: {
							rows: 4,
							cols: 3
				},
			},
			480: {
				grid: {
							rows: 2,
							cols: 3
				},
			},
			500: {
				grid: {
							rows: 2,
							cols: 4
				},
			},
			768: {
				grid: {
							rows: 4,
							cols: 4
				},
			},
			812: {
				grid: {
							rows: 2,
							cols: 5
				},
			},
			820: {
				grid: {
							rows: 4,
							cols: 4
				},
			},
			915: {
				grid: {
							rows: 2,
							cols: 6
				},
			},
			1368: {
				grid: {
							rows: 3,
							cols: 6
				},
			},
	  },
		});

	splide_grid.mount( window.splide.Extensions );

}
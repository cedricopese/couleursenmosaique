export function getTranslateValues (element) {
	const style = window.getComputedStyle(element)
	const matrix = style['transform'] || style.webkitTransform || style.mozTransform

	// No transform property. Simply return 0 values.
	if (matrix === 'none' || typeof matrix === 'undefined') {
		return {
			x: 0,
			y: 0,
			z: 0
		}
	}

	// Can either be 2d or 3d transform
	const matrixType = matrix.includes('3d') ? '3d' : '2d'
	const matrixValues = matrix.match(/matrix.*\((.+)\)/)[1].split(', ')

	// 2d matrices have 6 values
	// Last 2 values are X and Y.
	// 2d matrices does not have Z value.
	if (matrixType === '2d') {
		return {
			x: matrixValues[4],
			y: matrixValues[5],
			z: 0
		}
	}

	// 3d matrices have 16 values
	// The 13th, 14th, and 15th values are X, Y, and Z
	if (matrixType === '3d') {
		return {
			x: matrixValues[12],
			y: matrixValues[13],
			z: matrixValues[14]
		}
	}
}

export function vwTOpx(value) {
	var w = window,
	d = document,
	e = d.documentElement,
	g = d.getElementsByTagName('body')[0],
	x = w.innerWidth || e.clientWidth || g.clientWidth,
	y = w.innerHeight|| e.clientHeight|| g.clientHeight;

	var result = (x*value)/100;
	// document.getElementById("result_vw_px").innerHTML = result;  // affichage du résultat (facultatif)
	return result;
}
	
export function replace_images (){
	let img_tags = document.getElementsByTagName('img');
	let img_list = Array.prototype.filter.call( img_tags , function(img) {
		let div = document.createElement("div");
		div.classList.add('image_replaced');
		div.style.backgroundImage = 'url('+img.getAttribute('src')+')';
		img.parentNode.insertBefore(div, img);
	});
}
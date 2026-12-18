<!DOCTYPE html>
<html>
<head>
	<meta charset="utf-8">

	<meta name="viewport" content="user-scalable=no, initial-scale=1, maximum-scale=1, minimum-scale=1, width=device-width, height=device-height" />
	<script src="<?php echo $host ?>assets/js/navigo/navigo.min.js"></script>
	<script src="<?php echo $host ?>assets/js/anime/anime.min.js"></script>
	<script src="<?php echo $host ?>assets/js/gsap/minified/gsap.min.js"></script>
	<script src="<?php echo $host ?>assets/js/gsap/minified/ScrollTrigger.min.js"></script>
	<script src="<?php echo $host ?>assets/js/smoothscroll-master/smoothscroll.min.js"></script>
	<script src="<?php echo $host ?>assets/js/splide-4.1.3/dist/js/splide.min.js"></script>
	<script src="<?php echo $host ?>assets/js/splide-extension-grid-master/dist/js/splide-extension-grid.min.js"></script>
	<link href="<?php echo $host ?>assets/js/splide-4.1.3/dist/css/splide.min.css" rel="stylesheet">
	<script src="https://ajax.googleapis.com/ajax/libs/jquery/3.5.1/jquery.min.js"></script>

	<link href="https://wp.couleursenmosaique.fr/wp-includes/css/dist/block-editor/style.css" rel="stylesheet">
	<link href="https://wp.couleursenmosaique.fr/wp-includes/css/dist/block-library/style.css" rel="stylesheet">
	<link href="https://wp.couleursenmosaique.fr/wp-includes/css/dist/block-directory/style.css" rel="stylesheet">
	<link href="https://wp.couleursenmosaique.fr/wp-includes/css/dist/patterns/style.css" rel="stylesheet">
<!-- 	<link href="https://wp.couleursenmosaique.fr/wp-includes/blocks/heading/style.min.css?ver=6.5.2" rel="stylesheet">
	<link href="https://wp.couleursenmosaique.fr/wp-includes/blocks/gallery/style.min.css?ver=6.5.2" rel="stylesheet">
	<link href="https://wp.couleursenmosaique.fr/wp-includes/blocks/image/style.min.css?ver=6.5.2" rel="stylesheet">
	<link href="https://wp.couleursenmosaique.fr/wp-includes/blocks/group/style.min.css?ver=6.5.2" rel="stylesheet">
	<link href="https://wp.couleursenmosaique.fr/wp-includes/blocks/pattern/style.min.css?ver=6.5.2" rel="stylesheet">
	<link href="https://wp.couleursenmosaique.fr/wp-includes/blocks/paragraph/style.min.css?ver=6.5.2" rel="stylesheet">
	<link href="https://wp.couleursenmosaique.fr/wp-includes/blocks/column/style.min.css?ver=6.5.2" rel="stylesheet">
	<link href="https://wp.couleursenmosaique.fr/wp-includes/blocks/columns/style.min.css?ver=6.5.2" rel="stylesheet">
	<link href="https://wp.couleursenmosaique.fr/wp-includes/blocks/button/style.min.css?ver=6.5.2" rel="stylesheet">
	<link href="https://wp.couleursenmosaique.fr/wp-includes/blocks/block/style.min.css?ver=6.5.2" rel="stylesheet">
	<link href="https://wp.couleursenmosaique.fr/wp-includes/blocks/template-part/style.min.css?ver=6.5.2" rel="stylesheet">
	<link href="https://wp.couleursenmosaique.fr/wp-includes/blocks/navigation/style.min.css?ver=6.5.2" rel="stylesheet">-->
	<!-- <link href="https://wp.couleursenmosaique.fr/wp-content/themes/couleursmosaique/style.css" rel="stylesheet"> -->
	<!-- <link href="https://wp.couleursenmosaique.fr/wp-content/themes/couleursmosaique/stylesheet.css" rel="stylesheet">  -->
	<!-- <link href="https://wp.couleursenmosaique.fr/wp-content/themes/couleursmosaique/assets/css/custom_style.css" rel="stylesheet"> -->
	<!-- <link href="<?php echo $host ?>style.css" rel="stylesheet"> -->
	<link href="<?php echo $host ?>assets/css/resets.css?ver=<?php echo $version ?>" rel="stylesheet">
	<link href="<?php echo $host ?>assets/css/base.css?ver=<?php echo $version ?>" rel="stylesheet">
	<link href="<?php echo $host ?>assets/css/style.css?ver=<?php echo $version ?>" rel="stylesheet">
	<title><?php echo($page_title); ?></title>

<!-- Google Tag Manager -->
<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','GTM-5JXK2DRN');</script>
<!-- End Google Tag Manager -->

</head>
<body>
<!-- Google Tag Manager (noscript) -->
<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-5JXK2DRN"
height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>
<!-- End Google Tag Manager (noscript) -->

<!-- <div class="smoothscroll">
      <div class="container">
        <div class="container__body">

  		    <div style="display: contents">


<page-container> -->

	<header>
		<div class="site-branding">
			<div class="site-logo">Couleurs<br>En Mosaïque</div>
			<div class="site-infos">
				<p class="site-description"><span>Atelier de mosaïque sur Lille </span><span class="site-author">par <a href="/florence-sagnard" data-navigo>Florence Sagnard</a></span></p>
				<p class="site-address">103 rue Pasteur,<br> 59110 La Madeleine</p>
				<p class="site-phone">Réservation au :<br>06 52 24 15 73</p>
			</div>
		</div>
		<ul class="site-menu">
			<?php print_r($menu); ?>
		</ul>
	</header>

	<main>

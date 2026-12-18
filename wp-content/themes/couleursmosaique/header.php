<?php
/**
 * The header for our theme
 *
 * This is the template that displays all of the <head> section and everything up until <div id="content">
 *
 * @link https://developer.wordpress.org/themes/basics/template-files/#template-partials
 *
 * @package Couleurs_En_Mosaïque
 */

?>
<!doctype html>
<html <?php language_attributes(); ?>>
<head>
	<meta charset="<?php bloginfo( 'charset' ); ?>">
	<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1.0, user-scalable=no">
	<link rel="profile" href="https://gmpg.org/xfn/11">

	<?php wp_head(); ?>
</head>

<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
<div id="page" class="site">
	<!-- <a class="skip-link screen-reader-text" href="#primary"><?php //esc_html_e( 'Skip to content', 'couleursmosaique' ); ?></a> -->

	<header id="masthead" class="site-header">
		<div class="site-branding">
			<?php
			the_custom_logo();
			if ( is_front_page() && is_home() ) :
				?>
				<h1 class="site-title"><a href="<?php echo esc_url( home_url( '/' ) ); ?>" rel="home"><?php bloginfo( 'name' ); ?></a></h1>
			
				<?php
			else :
				?>
				<!-- <p class="site-title"><a href="<?php //echo esc_url( home_url( '/' ) ); ?>" rel="home"><?php //bloginfo( 'name' ); ?></a></p> -->
				<p class="site-title"><a href="<?php echo esc_url( home_url( '/' ) ); ?>" rel="home">Couleurs<br />En Mosaïque</a></p>

				<?php
			endif;?>
			
			
		</div><!-- .site-branding -->

		<div class="site-contact-infos">
			<?php $couleursmosaique_description = get_bloginfo( 'description', 'display' );
			if ( $couleursmosaique_description || is_customize_preview() ) :
				?>
				<div class="site-description"><p><?php echo $couleursmosaique_description; ?><br/><span class="site-author">Par <a href="/florence-sagnard">Florence Sagnard</a></span></p>
				</div>
			<?php endif; ?>

				<!-- <p><span>103 rue Pasteur, </span><br/><span>59110 La Madeleine</span></p>
				<p><span>Réservation au : </span><br/><span>06 52 24 15 73</span></p> -->
		</div>

		<nav id="site-navigation" class="main-navigation">
			<button class="menu-toggle" aria-controls="primary-menu" aria-expanded="false"><?php esc_html_e( 'Primary Menu', 'couleursmosaique' ); ?></button>
			<?php
			wp_nav_menu(
				array(
					'theme_location' => 'menu-1',
					'menu_id'        => 'primary-menu',
				)
			);
			?>
		</nav><!-- #site-navigation -->
	</header><!-- #masthead -->

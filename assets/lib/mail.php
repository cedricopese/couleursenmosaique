<?php
// include './sanitizer.php';



	if (isset($_POST['_wpcf7'])) {
        $name = $_REQUEST['your-name'];
        $firstname = $_REQUEST['your-firstname'];
        $email = $_REQUEST['your-email'];
        $subject = $_REQUEST['your-subject'];
        $message = $_REQUEST['your-message'];

      // Set your email address where you want to receive emails. 
       $to = 'contact@couleursenmosaique.fr';
       // $subject = 'Contact Request From Website';
       $headers = [	
       					'From' => $firstname." ".$name." <".$email.">",
							// 'Cc' => $firstname." ".$name." <".$email.">",
							'X-Sender' => 'Couleurs En Mosaïque <contact@couleursenmosaique.fr>',
							'X-Mailer' => 'PHP/' . phpversion(),
							'X-Priority' => '1',
							'Reply-To' => $email,
							'Return-Path' => $email,
							'MIME-Version' => '1.0',
							'Content-Type' => 'text/html; charset=utf-8'
						];

       $headers_copy = [	
       					'From' => 'Couleurs En Mosaïque <contact@couleursenmosaique.fr>',
							// 'Cc' => $firstname." ".$name." <".$email.">",
							// 'X-Sender' => $firstname." ".$name." <".$email.">",
							'X-Mailer' => 'PHP/' . phpversion(),
							'X-Priority' => '1',
							'Reply-To' => 'contact@couleursenmosaique.fr',
							'Return-Path' => 'contact@couleursenmosaique.fr',
							'MIME-Version' => '1.0',
							'Content-Type' => 'text/html; charset=utf-8'
						];

       // $headers = "From: ".$name." <".$email."> \r\n";
       $send_email = mail($to,$subject,$message,$headers);
       if($send_email)
        {
         	$response = ['status' => 'success'];

         	$message_copy = 	'Bonjour,<br>
										<br>
										Nous avons bien reçu votre message...<br><br>
										Cordialement,<br>
										<br>
										Couleurs En Mosaïque<br>
										Atelier de mosaïque sur Lille par Florence Sagnard<br>
										103 rue Pasteur, 59110 La Madeleine<br>
										06 52 24 15 73<br>
										---<br><br>
										'.$message.'
										';
       		$send_email_copy = mail($email,$subject,$message_copy,$headers_copy);

       		if($send_email_copy)
        		{
         		$response_copy = ['status' => 'success'];

        		} else {
          		
          		$response_copy = ['status' => 'error'];
        		}  

        		array_push($response, $response_copy);
        	}
        else
        {
          $response = ['status' => 'error'];
        }
       	 echo json_encode($response);   
  }

  
  // echo json_encode($_POST);
?>
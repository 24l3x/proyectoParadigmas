import os
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr
from dotenv import load_dotenv

load_dotenv()


class ServicioCorreo:
    def __init__(self):
        self.smtp_server = "smtp.gmail.com"
        self.smtp_port = 587
        self.remitente = os.getenv("SMTP_EMAIL")
        self.password = os.getenv("SMTP_PASSWORD")
        self.display_name = os.getenv("SMTP_DISPLAY_NAME", "Clínica DOMA")

    def enviar_confirmacion_cita(
        self,
        destinatario: str,
        num_cita: int,
        nombre_paciente: str,
        fecha: str,
        hora: str,
        nombre_medico: str,
    ) -> bool:
        if not self.remitente or not self.password or not destinatario:
            print("Aviso: Faltan credenciales SMTP o correo de destinatario.")
            return False

        mensaje = MIMEMultipart("alternative")
        mensaje["Subject"] = "Confirmación de Cita - Clínica DOMA"
        mensaje["From"] = formataddr((self.display_name, self.remitente))
        mensaje["To"] = destinatario

        cuerpo_html = f"""
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
          <div style="background-color: #064E46; color: #ffffff; padding: 18px 24px;">
            <h2 style="margin: 0; font-size: 18px;">Clínica DOMA • Confirmación de Cita</h2>
          </div>
          <div style="padding: 24px; color: #0f172a; font-size: 14px; line-height: 1.6;">
            <p style="margin-top: 0;">Hola <strong>{nombre_paciente}</strong>,</p>
            <p>Tu cita médica ha sido registrada exitosamente con los siguientes datos:</p>
            <table style="width: 100%; border-collapse: collapse; margin: 16px 0; background-color: #f8fafc; border-radius: 8px;">
              <tr>
                <td style="padding: 10px 14px; color: #64748b;">Fecha</td>
                <td style="padding: 10px 14px; font-weight: bold;">{fecha}</td>
              </tr>
              <tr>
                <td style="padding: 10px 14px; color: #64748b;">Hora</td>
                <td style="padding: 10px 14px; font-weight: bold;">{hora}</td>
              </tr>
              <tr>
                <td style="padding: 10px 14px; color: #64748b;">Médico</td>
                <td style="padding: 10px 14px; font-weight: bold;">{nombre_medico}</td>
              </tr>
            </table>
            <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">
              Por favor llega 10 minutos antes para realizar tu Check-In en recepción.
            </p>
          </div>
        </div>
        """

        mensaje.attach(MIMEText(cuerpo_html, "html", "utf-8"))

        try:
            with smtplib.SMTP(self.smtp_server, self.smtp_port) as servidor:
                servidor.starttls()
                servidor.login(self.remitente, self.password)
                servidor.sendmail(self.remitente, destinatario, mensaje.as_string())
            print(f"Correo de confirmación enviado a {destinatario} (Cita #{num_cita})")
            return True
        except Exception as e:
            print(f"Error al enviar correo SMTP: {e}")
            return False

    def enviar_cancelacion_cita(
        self,
        destinatario: str,
        num_cita: int,
        nombre_paciente: str,
        fecha: str,
        hora: str,
        nombre_medico: str,
        motivo: str = "Cancelada por el usuario",
    ) -> bool:
        if not self.remitente or not self.password or not destinatario:
            print("Aviso: Faltan credenciales SMTP o correo de destinatario.")
            return False

        mensaje = MIMEMultipart("alternative")
        mensaje["Subject"] = "Cancelación de Cita - Clínica DOMA"
        mensaje["From"] = formataddr((self.display_name, self.remitente))
        mensaje["To"] = destinatario

        cuerpo_html = f"""
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
          <div style="background-color: #e11d48; color: #ffffff; padding: 18px 24px;">
            <h2 style="margin: 0; font-size: 18px;">Clínica DOMA • Cancelación de Cita</h2>
          </div>
          <div style="padding: 24px; color: #0f172a; font-size: 14px; line-height: 1.6;">
            <p style="margin-top: 0;">Hola <strong>{nombre_paciente}</strong>,</p>
            <p>Te informamos que tu cita médica ha sido cancelada. Aquí tienes el resumen:</p>
            <table style="width: 100%; border-collapse: collapse; margin: 16px 0; background-color: #f8fafc; border-radius: 8px;">
              <tr>
                <td style="padding: 10px 14px; color: #64748b;">Fecha</td>
                <td style="padding: 10px 14px; font-weight: bold;">{fecha}</td>
              </tr>
              <tr>
                <td style="padding: 10px 14px; color: #64748b;">Hora</td>
                <td style="padding: 10px 14px; font-weight: bold;">{hora}</td>
              </tr>
              <tr>
                <td style="padding: 10px 14px; color: #64748b;">Médico</td>
                <td style="padding: 10px 14px; font-weight: bold;">{nombre_medico}</td>
              </tr>
              <tr>
                <td style="padding: 10px 14px; color: #64748b;">Motivo</td>
                <td style="padding: 10px 14px; font-weight: bold;">{motivo}</td>
              </tr>
            </table>
            <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">
              Si deseas reprogramar tu consulta, puedes agendar una nueva cita desde el portal de Clínica DOMA.
            </p>
          </div>
        </div>
        """

        mensaje.attach(MIMEText(cuerpo_html, "html", "utf-8"))

        try:
            with smtplib.SMTP(self.smtp_server, self.smtp_port) as servidor:
                servidor.starttls()
                servidor.login(self.remitente, self.password)
                servidor.sendmail(self.remitente, destinatario, mensaje.as_string())
            print(f"Correo de cancelación enviado a {destinatario} (Cita #{num_cita})")
            return True
        except Exception as e:
            print(f"Error al enviar correo SMTP de cancelación: {e}")
            return False

    def enviar_credenciales_paciente(
        self,
        destinatario: str,
        nombre_paciente: str,
        num_paciente: str,
        correo_acceso: str,
        contrasena: str,
    ) -> bool:
        if not self.remitente or not self.password or not destinatario:
            print("Aviso: Faltan credenciales SMTP o correo de destinatario.")
            return False

        mensaje = MIMEMultipart("alternative")
        mensaje["Subject"] = "Bienvenido a Clínica DOMA - Tus credenciales de acceso"
        mensaje["From"] = formataddr((self.display_name, self.remitente))
        mensaje["To"] = destinatario

        cuerpo_html = f"""
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
          <div style="background-color: #064E46; color: #ffffff; padding: 18px 24px;">
            <h2 style="margin: 0; font-size: 18px;">Clínica DOMA • Bienvenido al Portal de Pacientes</h2>
          </div>
          <div style="padding: 24px; color: #0f172a; font-size: 14px; line-height: 1.6;">
            <p style="margin-top: 0;">Hola <strong>{nombre_paciente}</strong>,</p>
            <p>Tu cuenta de paciente ha sido creada exitosamente. A continuación te compartimos tus datos de acceso:</p>
            <table style="width: 100%; border-collapse: collapse; margin: 16px 0; background-color: #f8fafc; border-radius: 8px;">
              <tr>
                <td style="padding: 10px 14px; color: #64748b;">Número de Paciente</td>
                <td style="padding: 10px 14px; font-weight: bold;">{num_paciente}</td>
              </tr>
              <tr>
                <td style="padding: 10px 14px; color: #64748b;">Correo de acceso</td>
                <td style="padding: 10px 14px; font-weight: bold;">{correo_acceso}</td>
              </tr>
              <tr>
                <td style="padding: 10px 14px; color: #64748b;">Contraseña</td>
                <td style="padding: 10px 14px; font-weight: bold; font-family: monospace; font-size: 15px;">{contrasena}</td>
              </tr>
            </table>
            <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">
              Guarda estas credenciales en un lugar seguro para consultar y agendar tus citas en Clínica DOMA.
            </p>
          </div>
        </div>
        """

        mensaje.attach(MIMEText(cuerpo_html, "html", "utf-8"))

        try:
            with smtplib.SMTP(self.smtp_server, self.smtp_port) as servidor:
                servidor.starttls()
                servidor.login(self.remitente, self.password)
                servidor.sendmail(self.remitente, destinatario, mensaje.as_string())
            print(f"Correo de bienvenida enviado a {destinatario} ({num_paciente})")
            return True
        except Exception as e:
            print(f"Error al enviar correo SMTP de bienvenida: {e}")
            return False

    def enviar_codigo_recuperacion(
        self,
        destinatario: str,
        nombre_usuario: str,
        codigo: str,
    ) -> bool:
        if not self.remitente or not self.password or not destinatario:
            print("Aviso: Faltan credenciales SMTP o correo de destinatario.")
            return False
        if self.remitente.strip() in ("-", "none", "desactivado") or self.password.strip() in ("-", "none", "desactivado"):
            print("Aviso: SMTP desactivado en este entorno.")
            return False

        mensaje = MIMEMultipart("alternative")
        mensaje["Subject"] = "Código de recuperación de contraseña - Clínica DOMA"
        mensaje["From"] = formataddr((self.display_name, self.remitente))
        mensaje["To"] = destinatario

        cuerpo_html = f"""
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
          <div style="background-color: #064E46; color: #ffffff; padding: 18px 24px;">
            <h2 style="margin: 0; font-size: 18px;">Clínica DOMA • Recuperación de Contraseña</h2>
          </div>
          <div style="padding: 24px; color: #0f172a; font-size: 14px; line-height: 1.6;">
            <p style="margin-top: 0;">Hola <strong>{nombre_usuario}</strong>,</p>
            <p>Recibimos una solicitud para restablecer tu contraseña de acceso a Clínica DOMA. Usa el siguiente código de verificación:</p>
            <div style="margin: 20px 0; padding: 16px; background-color: #edf5f2; border: 1px dashed #064E46; border-radius: 10px; text-align: center;">
              <span style="font-family: monospace; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #064E46;">{codigo}</span>
            </div>
            <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">
              Este código vence en 10 minutos. Si no solicitaste este cambio, puedes ignorar este mensaje.
            </p>
          </div>
        </div>
        """

        mensaje.attach(MIMEText(cuerpo_html, "html", "utf-8"))

        try:
            with smtplib.SMTP(self.smtp_server, self.smtp_port, timeout=8) as servidor:
                servidor.starttls()
                servidor.login(self.remitente, self.password)
                servidor.sendmail(self.remitente, destinatario, mensaje.as_string())
            print(f"Correo de recuperación enviado a {destinatario}")
            return True
        except Exception as e:
            print(f"Error al enviar correo SMTP de recuperación: {e}")
            return False
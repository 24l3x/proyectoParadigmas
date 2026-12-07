import html
import json
import os
import smtplib
import urllib.error
import urllib.request
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr
from dotenv import load_dotenv

load_dotenv()


class ServicioCorreo:
    def __init__(self):
        self.smtp_server = "smtp.gmail.com"
        self.smtp_port = 587
        self.remitente = (os.getenv("SMTP_EMAIL") or "").strip()
        self.password = (os.getenv("SMTP_PASSWORD") or "").strip()
        self.display_name = (os.getenv("SMTP_DISPLAY_NAME") or "Clínica DOMA").strip()
        # Proveedores HTTPS (puerto 443) compatibles con Render Free Tier
        self.brevo_api_key = (os.getenv("BREVO_API_KEY") or "").strip()
        self.webhook_url = (os.getenv("EMAIL_WEBHOOK_URL") or "").strip()
        self.webhook_token = (os.getenv("EMAIL_WEBHOOK_TOKEN") or "").strip()

    def _enviar_via_brevo(self, destinatario: str, asunto: str, cuerpo_html: str) -> bool:
        remitente_valido = self.remitente if "@" in self.remitente else None
        if not self.brevo_api_key or not remitente_valido:
            return False

        payload = json.dumps(
            {
                "sender": {"name": self.display_name, "email": remitente_valido},
                "to": [{"email": destinatario}],
                "subject": asunto,
                "htmlContent": cuerpo_html,
            }
        ).encode("utf-8")

        req = urllib.request.Request(
            "https://api.brevo.com/v3/smtp/email",
            data=payload,
            headers={
                "api-key": self.brevo_api_key,
                "Content-Type": "application/json",
                "Accept": "application/json",
                "User-Agent": "ClinicaDOMA/1.0",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=12) as resp:
                if 200 <= resp.status < 300:
                    print(f"Correo enviado vía Brevo HTTPS a {destinatario} ({asunto})")
                    return True
                print(f"Respuesta inesperada de Brevo ({resp.status})")
                return False
        except urllib.error.HTTPError as e:
            detalle = e.read().decode("utf-8", errors="ignore")
            print(f"Error HTTP de Brevo ({e.code}): {detalle}")
            return False
        except Exception as e:
            print(f"Error al enviar correo vía Brevo HTTPS: {e}")
            return False

    def _enviar_via_webhook(self, destinatario: str, asunto: str, cuerpo_html: str) -> bool:
        if not self.webhook_url:
            return False

        payload = json.dumps(
            {
                "token": self.webhook_token,
                "to": destinatario,
                "subject": asunto,
                "html": cuerpo_html,
                "name": self.display_name,
            }
        ).encode("utf-8")

        req = urllib.request.Request(
            self.webhook_url,
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                cuerpo = resp.read().decode("utf-8", errors="ignore")
                if 200 <= resp.status < 300:
                    try:
                        data = json.loads(cuerpo)
                        if data.get("ok") is False:
                            print(f"Error en webhook de correo: {data.get('error')}")
                            return False
                    except Exception:
                        pass
                    print(f"Correo enviado vía Webhook HTTPS a {destinatario} ({asunto})")
                    return True
                print(f"Error HTTP en webhook de correo ({resp.status}): {cuerpo[:200]}")
                return False
        except Exception as e:
            print(f"Error al enviar correo vía Webhook HTTPS: {e}")
            return False

    def _enviar_via_smtp(self, destinatario: str, asunto: str, cuerpo_html: str) -> bool:
        if not self.remitente or not self.password:
            print("Aviso: Faltan credenciales SMTP.")
            return False
        if self.remitente in ("-", "none", "desactivado") or self.password in ("-", "none", "desactivado"):
            print("Aviso: SMTP desactivado en este entorno.")
            return False

        mensaje = MIMEMultipart("alternative")
        mensaje["Subject"] = asunto
        mensaje["From"] = formataddr((self.display_name, self.remitente))
        mensaje["To"] = destinatario
        mensaje.attach(MIMEText(cuerpo_html, "html", "utf-8"))

        try:
            with smtplib.SMTP(self.smtp_server, self.smtp_port, timeout=10) as servidor:
                servidor.starttls()
                servidor.login(self.remitente, self.password)
                servidor.sendmail(self.remitente, destinatario, mensaje.as_string())
            print(f"Correo enviado vía SMTP a {destinatario} ({asunto})")
            return True
        except Exception as e:
            print(f"Error al enviar correo SMTP: {e}")
            return False

    def _enviar_html(self, destinatario: str, asunto: str, cuerpo_html: str) -> bool:
        if not destinatario:
            print("Aviso: Falta correo de destinatario.")
            return False

        # 1. Brevo API HTTPS (puerto 443 — compatible con Render Free)
        if self.brevo_api_key:
            if self._enviar_via_brevo(destinatario, asunto, cuerpo_html):
                return True

        # 2. Google Apps Script / Webhook HTTPS (puerto 443 — usa tu propio Gmail)
        if self.webhook_url:
            if self._enviar_via_webhook(destinatario, asunto, cuerpo_html):
                return True

        # 3. Respaldo SMTP tradicional (ideal para desarrollo local)
        return self._enviar_via_smtp(destinatario, asunto, cuerpo_html)

    def enviar_confirmacion_cita(
        self,
        destinatario: str,
        num_cita: int,
        nombre_paciente: str,
        fecha: str,
        hora: str,
        nombre_medico: str,
    ) -> bool:
        cuerpo_html = f"""
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
          <div style="background-color: #064E46; color: #ffffff; padding: 18px 24px;">
            <h2 style="margin: 0; font-size: 18px;">Clínica DOMA • Confirmación de Cita #{num_cita}</h2>
          </div>
          <div style="padding: 24px; color: #0f172a; font-size: 14px; line-height: 1.6;">
            <p style="margin-top: 0;">Hola <strong>{html.escape(str(nombre_paciente))}</strong>,</p>
            <p>Tu cita médica ha sido registrada exitosamente con los siguientes datos:</p>
            <table style="width: 100%; border-collapse: collapse; margin: 16px 0; background-color: #f8fafc; border-radius: 8px;">
              <tr>
                <td style="padding: 10px 14px; color: #64748b;">Fecha</td>
                <td style="padding: 10px 14px; font-weight: bold;">{html.escape(str(fecha))}</td>
              </tr>
              <tr>
                <td style="padding: 10px 14px; color: #64748b;">Hora</td>
                <td style="padding: 10px 14px; font-weight: bold;">{html.escape(str(hora))}</td>
              </tr>
              <tr>
                <td style="padding: 10px 14px; color: #64748b;">Médico</td>
                <td style="padding: 10px 14px; font-weight: bold;">{html.escape(str(nombre_medico))}</td>
              </tr>
            </table>
            <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">
              Por favor llega 10 minutos antes para realizar tu Check-In en recepción.
            </p>
          </div>
        </div>
        """
        return self._enviar_html(destinatario, "Confirmación de Cita - Clínica DOMA", cuerpo_html)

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
        cuerpo_html = f"""
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
          <div style="background-color: #e11d48; color: #ffffff; padding: 18px 24px;">
            <h2 style="margin: 0; font-size: 18px;">Clínica DOMA • Cancelación de Cita #{num_cita}</h2>
          </div>
          <div style="padding: 24px; color: #0f172a; font-size: 14px; line-height: 1.6;">
            <p style="margin-top: 0;">Hola <strong>{html.escape(str(nombre_paciente))}</strong>,</p>
            <p>Te informamos que tu cita médica ha sido cancelada. Aquí tienes el resumen:</p>
            <table style="width: 100%; border-collapse: collapse; margin: 16px 0; background-color: #f8fafc; border-radius: 8px;">
              <tr>
                <td style="padding: 10px 14px; color: #64748b;">Fecha</td>
                <td style="padding: 10px 14px; font-weight: bold;">{html.escape(str(fecha))}</td>
              </tr>
              <tr>
                <td style="padding: 10px 14px; color: #64748b;">Hora</td>
                <td style="padding: 10px 14px; font-weight: bold;">{html.escape(str(hora))}</td>
              </tr>
              <tr>
                <td style="padding: 10px 14px; color: #64748b;">Médico</td>
                <td style="padding: 10px 14px; font-weight: bold;">{html.escape(str(nombre_medico))}</td>
              </tr>
              <tr>
                <td style="padding: 10px 14px; color: #64748b;">Motivo</td>
                <td style="padding: 10px 14px; font-weight: bold;">{html.escape(str(motivo))}</td>
              </tr>
            </table>
            <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">
              Si deseas reprogramar tu consulta, puedes agendar una nueva cita desde el portal de Clínica DOMA.
            </p>
          </div>
        </div>
        """
        return self._enviar_html(destinatario, "Cancelación de Cita - Clínica DOMA", cuerpo_html)

    def enviar_credenciales_paciente(
        self,
        destinatario: str,
        nombre_paciente: str,
        num_paciente: str,
        correo_acceso: str,
        contrasena: str,
    ) -> bool:
        cuerpo_html = f"""
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
          <div style="background-color: #064E46; color: #ffffff; padding: 18px 24px;">
            <h2 style="margin: 0; font-size: 18px;">Clínica DOMA • Bienvenido al Portal</h2>
          </div>
          <div style="padding: 24px; color: #0f172a; font-size: 14px; line-height: 1.6;">
            <p style="margin-top: 0;">Hola <strong>{html.escape(str(nombre_paciente))}</strong>,</p>
            <p>Tu cuenta en Clínica DOMA ha sido creada exitosamente. A continuación te compartimos tus datos de acceso:</p>
            <table style="width: 100%; border-collapse: collapse; margin: 16px 0; background-color: #f8fafc; border-radius: 8px;">
              <tr>
                <td style="padding: 10px 14px; color: #64748b;">Identificador</td>
                <td style="padding: 10px 14px; font-weight: bold;">{html.escape(str(num_paciente))}</td>
              </tr>
              <tr>
                <td style="padding: 10px 14px; color: #64748b;">Correo de acceso</td>
                <td style="padding: 10px 14px; font-weight: bold;">{html.escape(str(correo_acceso))}</td>
              </tr>
              <tr>
                <td style="padding: 10px 14px; color: #64748b;">Contraseña</td>
                <td style="padding: 10px 14px; font-weight: bold; font-family: monospace; font-size: 15px;">{html.escape(str(contrasena))}</td>
              </tr>
            </table>
            <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">
              Guarda estas credenciales en un lugar seguro para acceder a Clínica DOMA.
            </p>
          </div>
        </div>
        """
        return self._enviar_html(
            destinatario,
            "Bienvenido a Clínica DOMA - Tus credenciales de acceso",
            cuerpo_html,
        )

    def enviar_codigo_recuperacion(
        self,
        destinatario: str,
        nombre_usuario: str,
        codigo: str,
    ) -> bool:
        cuerpo_html = f"""
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
          <div style="background-color: #064E46; color: #ffffff; padding: 18px 24px;">
            <h2 style="margin: 0; font-size: 18px;">Clínica DOMA • Recuperación de Contraseña</h2>
          </div>
          <div style="padding: 24px; color: #0f172a; font-size: 14px; line-height: 1.6;">
            <p style="margin-top: 0;">Hola <strong>{html.escape(str(nombre_usuario))}</strong>,</p>
            <p>Recibimos una solicitud para restablecer tu contraseña de acceso a Clínica DOMA. Usa el siguiente código de verificación:</p>
            <div style="margin: 20px 0; padding: 16px; background-color: #edf5f2; border: 1px dashed #064E46; border-radius: 10px; text-align: center;">
              <span style="font-family: monospace; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #064E46;">{html.escape(str(codigo))}</span>
            </div>
            <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">
              Este código vence en 10 minutos. Si no solicitaste este cambio, puedes ignorar este mensaje.
            </p>
          </div>
        </div>
        """
        return self._enviar_html(
            destinatario,
            "Código de recuperación de contraseña - Clínica DOMA",
            cuerpo_html,
        )

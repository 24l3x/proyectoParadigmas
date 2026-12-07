from abc import ABC, abstractmethod
import html
import json
import os
import smtplib
from typing import List
import urllib.error
import urllib.request
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr
from dotenv import load_dotenv

load_dotenv()


class ProveedorCorreo(ABC):
    """Clase base abstracta (Patrón Strategy) para canales de envío de correo."""

    @abstractmethod
    def esta_configurado(self) -> bool:
        """Indica si el proveedor tiene las variables mínimas para operar."""

    @abstractmethod
    def enviar(self, destinatario: str, asunto: str, cuerpo_html: str) -> bool:
        """Envía un correo HTML y devuelve True si fue exitoso."""


class ProveedorBrevoHTTPS(ProveedorCorreo):
    """Envía correos vía API REST HTTPS de Brevo (puerto 443, compatible con Render Free)."""

    ENDPOINT = "https://api.brevo.com/v3/smtp/email"

    def __init__(self, api_key: str, remitente: str, display_name: str) -> None:
        self._api_key = api_key.strip()
        self._remitente = remitente.strip()
        self._display_name = display_name.strip()

    def esta_configurado(self) -> bool:
        return bool(self._api_key and "@" in self._remitente)

    def enviar(self, destinatario: str, asunto: str, cuerpo_html: str) -> bool:
        if not self.esta_configurado():
            return False

        payload = json.dumps(
            {
                "sender": {"name": self._display_name, "email": self._remitente},
                "to": [{"email": destinatario}],
                "subject": asunto,
                "htmlContent": cuerpo_html,
            }
        ).encode("utf-8")

        req = urllib.request.Request(
            self.ENDPOINT,
            data=payload,
            headers={
                "api-key": self._api_key,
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


class ProveedorWebhookHTTPS(ProveedorCorreo):
    """Envía correos vía Webhook HTTPS (ej. Google Apps Script sobre puerto 443)."""

    def __init__(self, webhook_url: str, token: str, display_name: str) -> None:
        self._webhook_url = webhook_url.strip()
        self._token = token.strip()
        self._display_name = display_name.strip()

    def esta_configurado(self) -> bool:
        return bool(self._webhook_url)

    def enviar(self, destinatario: str, asunto: str, cuerpo_html: str) -> bool:
        if not self.esta_configurado():
            return False

        payload = json.dumps(
            {
                "token": self._token,
                "to": destinatario,
                "subject": asunto,
                "html": cuerpo_html,
                "name": self._display_name,
            }
        ).encode("utf-8")

        req = urllib.request.Request(
            self._webhook_url,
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


class ProveedorGmailSMTP(ProveedorCorreo):
    """Envía correos mediante SMTP tradicional con STARTTLS (ideal en entorno local)."""

    def __init__(
        self,
        remitente: str,
        password: str,
        display_name: str,
        smtp_server: str = "smtp.gmail.com",
        smtp_port: int = 587,
    ) -> None:
        self._remitente = remitente.strip()
        self._password = password.strip()
        self._display_name = display_name.strip()
        self._smtp_server = smtp_server
        self._smtp_port = smtp_port

    def esta_configurado(self) -> bool:
        if not self._remitente or not self._password:
            return False
        invalidos = ("-", "none", "desactivado")
        return self._remitente not in invalidos and self._password not in invalidos

    def enviar(self, destinatario: str, asunto: str, cuerpo_html: str) -> bool:
        if not self.esta_configurado():
            print("Aviso: Credenciales SMTP no configuradas o desactivadas.")
            return False

        mensaje = MIMEMultipart("alternative")
        mensaje["Subject"] = asunto
        mensaje["From"] = formataddr((self._display_name, self._remitente))
        mensaje["To"] = destinatario
        mensaje.attach(MIMEText(cuerpo_html, "html", "utf-8"))

        try:
            with smtplib.SMTP(self._smtp_server, self._smtp_port, timeout=10) as servidor:
                servidor.starttls()
                servidor.login(self._remitente, self._password)
                servidor.sendmail(self._remitente, destinatario, mensaje.as_string())
            print(f"Correo enviado vía SMTP a {destinatario} ({asunto})")
            return True
        except Exception as e:
            print(f"Error al enviar correo SMTP: {e}")
            return False


class ServicioCorreo:
    """Fachada de correo que compone proveedores polimórficos y plantillas HTML seguras."""

    def __init__(self, proveedores: List[ProveedorCorreo] = None) -> None:
        self.remitente = (os.getenv("SMTP_EMAIL") or "").strip()
        self.password = (os.getenv("SMTP_PASSWORD") or "").strip()
        self.display_name = (os.getenv("SMTP_DISPLAY_NAME") or "Clínica DOMA").strip()
        self.brevo_api_key = (os.getenv("BREVO_API_KEY") or "").strip()
        self.webhook_url = (os.getenv("EMAIL_WEBHOOK_URL") or "").strip()
        self.webhook_token = (os.getenv("EMAIL_WEBHOOK_TOKEN") or "").strip()

        self._proveedores: List[ProveedorCorreo] = (
            proveedores
            if proveedores is not None
            else [
                ProveedorBrevoHTTPS(self.brevo_api_key, self.remitente, self.display_name),
                ProveedorWebhookHTTPS(self.webhook_url, self.webhook_token, self.display_name),
                ProveedorGmailSMTP(self.remitente, self.password, self.display_name),
            ]
        )

    def _enviar_html(self, destinatario: str, asunto: str, cuerpo_html: str) -> bool:
        if not destinatario:
            print("Aviso: Falta correo de destinatario.")
            return False

        for proveedor in self._proveedores:
            if proveedor.esta_configurado() and proveedor.enviar(destinatario, asunto, cuerpo_html):
                return True
        return False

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

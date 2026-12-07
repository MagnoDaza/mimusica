# Mi Música: guía de mantenimiento y réplica

Esta guía explica cómo está montado todo, cómo mantenerlo y cómo rehacerlo desde cero.
Última revisión: 2026-12-07.

---

## 1. Cómo funciona (en una imagen)

```
 Tu voz ─► Echo ─► Amazon (skill «casalexa», invocación «mi media»)
                       │  POST https://musica.app.yomagno.com/alexa
                       ▼
                 Pangolin Cloud (app.pangolin.net, org «magno-connect»)
                       │  túnel hasta el sitio «NAS UGREEN»
                       ▼
                 NAS 192.168.1.2:8081  ── contenedor «mimusica»
                       ▲                     (lee /volume1/Media/Music)
 Echo ─────────────────┘  GET https://musica.app.yomagno.com/stream/…  (el audio)
```

- **Amazon** solo entiende lo que dices y le pregunta al NAS qué hacer.
- **El Echo descarga la canción** directamente de `https://musica.app.yomagno.com/stream/…`.
- **Pangolin** publica el puerto 8081 del NAS en Internet con HTTPS. No hay que abrir puertos en el router.
- **La consola web** (`http://192.168.1.2:8090`) solo se ve en tu red de casa. Desde Internet solo están `/alexa`, `/stream`, `/art` y `/radio`.

---

## 2. Dónde está cada cosa

| Pieza | Dónde | Qué hay |
|---|---|---|
| Código | GitHub `MagnoDaza/mimusica` (en el PC: `C:\Users\magno\mimusica`) | App Node/TypeScript |
| Imagen Docker | `ghcr.io/magnodaza/mimusica:latest` | La construye GitHub Actions en cada push a `main` |
| Contenedores | NAS → Docker → Proyecto **mimusica** | Archivo: `Carpeta compartida/docker/mimusica/docker-compose.yaml` |
| Compose que corre en el NAS | `docker-compose.pangolin.yml` del repo | Copia exacta del NAS |
| Datos de la app | `docker/mimusica/data` en el NAS | Base de datos, dispositivos, historial |
| Música | `/volume1/Media/Music` en el NAS | Solo lectura |
| Skill de Alexa | developer.amazon.com → skill **casalexa** | Idioma principal: Spanish (MX) |
| Publicación en Internet | app.pangolin.net → org **magno-connect** | Recurso «Mi Musica (Alexa)» |
| DNS | Cloudflare → `yomagno.com` | Registros NS de `app` → Pangolin |

### Direcciones

| Servicio | Dirección pública | Tipo de dominio en Pangolin |
|---|---|---|
| Mi Música (Alexa) | `https://musica.app.yomagno.com` | dentro de `app.yomagno.com` (delegación NS) |
| Navidrome | `https://navidrome.app.yomagno.com` | dentro de `app.yomagno.com` (delegación NS) |
| Jellyfin | `https://jellyfin.app.yomagno.com` | dentro de `app.yomagno.com` (delegación NS) |
| Nextcloud | `https://nextcloud.yomagno.com` | dominio único (CNAME) |
| Collabora | `https://collabora.yomagno.com` | dominio único (CNAME) |
| OpenCloud | `https://opencloud.yomagno.com` | dominio único (CNAME) |

**Por qué está así:** el plan gratuito de Pangolin permite **5 dominios**. Un dominio delegado
(`app.yomagno.com`) cuenta como 1 aunque tenga muchos subdominios. Así quedan 4 sueltos + 1 delegado = 5.
**Cualquier servicio nuevo que publiques, ponlo dentro de `app.yomagno.com`** para no gastar dominios.

---

## 3. Calendario: lo que vence

| Qué | Cuándo | Qué hacer |
|---|---|---|
| Prueba de Pangolin Cloud (Business) | ~17 de diciembre de 2026 | Nada: pasa sola al plan **Basic** gratuito. Comprueba en Pangolin → Facturación que no superas 5 dominios y 15 recursos públicos. |
| Invitación beta de otra persona | 90 días después de invitarla | Volver a invitarla (sección 6). |
| Dominio `yomagno.com` | Renovación anual en Cloudflare | Pagar la renovación. |
| Certificados HTTPS | Se renuevan solos (Pangolin) | Nada. |
| Actualizaciones de la app | Solas, cada hora (Watchtower) | Nada. |

**Límites del plan Basic (gratis):** 5 usuarios, 5 sitios, 5 dominios, 15 recursos públicos.
No incluye recursos wildcard ni registros DNS personalizados.

---

## 4. Mantenimiento habitual

### Comprobar que todo funciona
1. Abre `http://192.168.1.2:8090` (consola). La pestaña **Mensajes** dice qué ha pasado y por qué.
2. Abre en el navegador `https://musica.app.yomagno.com/alexa`. Debe responder con un error tipo
   `invalid request` o 404. Eso es **bueno**: significa que llega al NAS.
3. Di: «Alexa, pide a mi media que ponga música de Kaleth Morales».

### Cambiar algo del contenedor (compose)
1. Edita `docker-compose.pangolin.yml` en el repo.
2. En el NAS: Docker → Proyecto → **mimusica** → **Configuración de Compose**. Pega el contenido nuevo.
3. Pulsa **Redistribuya** → **Despliegue**. Deja sin marcar «Extracción de la última imagen».
4. Haz commit y push del archivo para que el repo y el NAS sigan iguales.

### Cambiar el código
- Haz push a `main`. GitHub Actions comprueba el código y publica la imagen. Watchtower la instala sola en menos de una hora.
- **Trampa:** si cambias `server/alexa/model.ts` (las frases que entiende Alexa), Amazon **no** se entera sola:
  1. Descarga el modelo desde `http://192.168.1.2:8090/api/alexa/model`.
  2. En Amazon: skill casalexa → Build → Interaction Model → **JSON Editor** (en **Spanish (MX)**).
  3. Pega el modelo, pulsa **Save** y luego **Build skill**.

### Cambiar la dirección pública (como se hizo el 2026-12-07)
Hay que tocar **tres sitios**, y en este orden:
1. **Pangolin** → Recursos públicos → «Mi Musica (Alexa)» → General. Cambia el subdominio o el dominio base y pulsa **Guardar ajustes**.
2. **NAS** → compose → `PUBLIC_URL=https://…` → Redistribuya. Es la URL que la app da al Echo para descargar el audio.
3. **Amazon** → casalexa → Build → **Endpoint**:
   - Pon la URL con `/alexa` al final.
   - En el tipo de certificado, elige **«My development endpoint is a sub-domain of a domain that has a wildcard certificate…»**.
     Los dominios dentro de `app.yomagno.com` usan certificado wildcard (`*.app.yomagno.com`); si eliges la otra opción, Amazon responde «No puedo conectarme con la skill».
   - Pulsa **Guardar** y luego, en la pantalla principal del skill, **Crear skill** (build).
4. Prueba en Amazon → **Test** escribiendo «pide a mi media que ponga música de Kaleth Morales».

### Publicar un servicio nuevo (sin gastar dominios)
Cualquier servicio nuevo va como `nombre.app.yomagno.com`. **No hay que tocar Cloudflare**: `app.yomagno.com` ya está delegado a Pangolin, que crea el DNS y el certificado solo.
1. Averigua el puerto del servicio en el NAS (Docker → Contenedor → el contenedor → puertos). Ejemplo: `192.168.1.2:4533`.
2. Pangolin → **Recursos públicos** → **Añadir recurso**:
   - Tipo **HTTPS**, nombre a tu gusto.
   - **Subdominio**: el nombre que quieras (p. ej. `fotos`). **Dominio base**: `app.yomagno.com`.
   - Sitio **NAS UGREEN**. Destino: método `http`, IP `192.168.1.2`, el puerto del paso 1.
   - Pulsa **Crear recurso**.
3. Pestaña **Autenticación**: déjala **activada** (pide iniciar sesión con Pangolin antes de entrar), salvo que el servicio lo usen aparatos o apps que no pueden iniciar sesión en una web (Alexa, apps de móvil de Jellyfin/Navidrome/Nextcloud…). En ese caso desactívala y confía en el usuario y contraseña del propio servicio.
4. Dile al servicio su dirección nueva si la pide. Casi todos tienen una «URL pública», «dominios de confianza» o similar en su compose o en sus ajustes.
5. Abre `https://nombre.app.yomagno.com` desde el móvil con los datos móviles (fuera de casa). Los primeros minutos puede fallar mientras Pangolin saca el certificado.
6. Añade la fila a la tabla **Direcciones** (sección 2).

**Límite:** 15 recursos públicos en el plan gratis. Mira cuántos llevas en Pangolin → Recursos públicos.

---

## 5. Problemas conocidos y qué hacer

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| Alexa: «No puedo conectarme con la skill» | Amazon no llega al NAS, o el tipo de certificado del endpoint está mal | Mira en Pangolin → Registros → Solicitudes HTTP si llegan `POST /alexa` desde IPs de Amazon (72.21.x.x). Si no llegan, revisa el endpoint (sección 4). Si llegan, mira los registros del contenedor. |
| Registro del contenedor: `Rejected Alexa request: fetch failed` | El contenedor no sale a Internet para validar la firma de Amazon | El compose debe tener `network_mode: host`. |
| Alexa dice «Poniendo…» pero no suena; Mensajes: `MEDIA_ERROR_SERVICE_UNAVAILABLE` | El Echo no consigue descargar el audio | En Pangolin → Registros, mira si llegan `GET /stream/…`. Si no llegan, el fallo está entre el Echo y Pangolin: DNS del router, o que el Echo no acepte el certificado. Reinicia el Echo y el router y vuelve a probar. |
| Mensajes: «reproducción detenida tras 3 fallos seguidos» | Lo mismo que la fila anterior. La app para a propósito para no vaciar la cola. | Ídem. |
| Al redistribuir con «Extracción de la última imagen» sale `registry-1.docker.io … Timeout` | El NAS a veces no llega a Docker Hub (le pasa a la imagen de Watchtower; la de Mi Música está en ghcr.io y sí baja) | Vuelve a pulsar **Redistribuya** sin marcar la casilla: usa las imágenes ya descargadas. |
| Cortes intermitentes de todo (Alexa, `fetch failed`, Docker Hub con timeout) y el NAS avisa «Se detectó un conflicto de dirección IP 192.168.1.2» | Otro aparato de la red tiene la misma IP que el NAS. El NAS tiene la IP fija 192.168.1.2 y el router se la ha dado también a otro dispositivo. | En el router (192.168.1.1): busca el dispositivo con la MAC que indica el aviso. Reserva 192.168.1.2 para la MAC del NAS (`6c:1f:f7:aa:78:f3`), o saca .2 del rango DHCP. Después reinicia el otro aparato para que coja otra IP. |
| Nada funciona tras reiniciar el NAS | Pangolin o el contenedor no arrancaron | En Pangolin → Sitios, «NAS UGREEN» debe estar **Online**. En el NAS → Docker, mimusica debe estar «En ejecución». |

**Ver los registros del contenedor:** NAS → Docker → Proyecto mimusica → pestaña **Registro**.

**Ver qué peticiones llegan desde Internet:** Pangolin → Registros → **Solicitudes HTTP**. Filtra por el recurso «Mi Musica (Alexa)».

---

## 6. Invitar a otra persona con su propio Echo

El skill está en modo desarrollo: solo funciona en tus Echo y en los de quien invites como beta.

**Tú:**
1. developer.amazon.com → skill **casalexa** → pestaña **Distribution**.
2. Rellena **Skill Preview** si te lo pide:
   - nombre «Mi Música»;
   - descripción corta;
   - frases de ejemplo, como «Alexa, abre mi media»;
   - iconos de 108×108 y 512×512;
   - categoría Music & Audio.
3. Rellena **Privacy & Compliance**: no compras, no publicidad, no datos personales, no dirigido a niños. Pulsa **Save**.
4. Ve a **Availability** → **Beta Test**. Pon tu email como administrador.
5. Añade el **email de la cuenta de Amazon** de la otra persona y pulsa **Enable Beta Test**.

**La otra persona:**
1. Abre el email de Amazon desde el móvil, con la app Alexa abierta en su cuenta.
2. Pulsa el enlace de su país → **Aceptar** → **Habilitar**.
3. Le dice a su Echo: «Alexa, pide a mi media que ponga …». Su Echo tiene que estar en español.

**Para tener en cuenta:**
- Su Echo aparecerá en la consola (`:8090` → Dispositivos) como un Echo nuevo.
- La invitación dura **90 días**. Para renovarla, vuelve a la misma pantalla e invítala otra vez.
- La música que escucha sale por la subida de tu Internet de casa.
- **No publiques el skill en la tienda pública:** cualquiera podría activarlo y escuchar tu música.

---

## 7. Montarlo desde cero

Haz los pasos en este orden. Los valores entre `<>` son los tuyos.

### 7.1 NAS
1. Instala Docker (UGOS → Centro de Apps).
2. Crea la carpeta `docker/mimusica` y dentro la carpeta `data`.
3. Docker → Proyecto → **Crear**:
   - nombre `mimusica`;
   - ruta `docker/mimusica`;
   - pega `docker-compose.pangolin.yml` del repo, con tu URL pública en `PUBLIC_URL`.
4. Despliega y abre `http://<IP-del-NAS>:8090` para ver la consola.

### 7.2 Pangolin
1. Crea una cuenta en app.pangolin.net y una organización.
2. **Sitios → Añadir sitio** (tipo Newt). Instala en el NAS el contenedor que te indica, con su ID y su secreto. **Esos secretos los pegas tú**; no se comparten.
3. **Dominios → Agregar dominio → Delegación de dominio (NS)** → escribe `app.<tu-dominio>`. Pangolin te da 3 servidores NS (`ns1/ns2/ns3.pangolin-ns.net`).
4. En **Cloudflare** → DNS → añade 3 registros:
   - tipo **NS**;
   - nombre `app`;
   - valor `ns1.pangolin-ns.net`, `ns2.pangolin-ns.net` y `ns3.pangolin-ns.net` (uno por registro).
5. En Pangolin, pulsa **Actualizar** en el dominio hasta que diga **Verificado**. Tarda de segundos a minutos.
6. **Recursos públicos → Añadir recurso**:
   - tipo HTTPS;
   - subdominio `musica`, dominio base `app.<tu-dominio>`;
   - destino: sitio del NAS, `http`, `<IP-del-NAS>`, puerto **8081**;
   - en **Autenticación**, desactívala. Amazon no puede iniciar sesión; la app ya rechaza lo que no venga firmado por Amazon.

### 7.3 Amazon
1. developer.amazon.com → **Create Skill**:
   - nombre `casalexa`;
   - idioma Spanish (MX);
   - tipo Custom;
   - backend «Provision your own».
2. **Invocation name**: `mi media`.
3. **Interaction Model → JSON Editor**: pega el modelo de `http://<IP-del-NAS>:8090/api/alexa/model`. Pulsa Save y luego Build.
4. **Interfaces**: activa **Audio Player**.
5. **Endpoint**:
   - HTTPS → `https://musica.app.<tu-dominio>/alexa`;
   - certificado: «…sub-domain of a domain that has a wildcard certificate…»;
   - pulsa **Save**.
6. Copia el **Skill ID** y ponlo en el compose (`ALEXA_SKILL_ID`). Redistribuye.
7. **Test** → activa «Development» y escribe «pide a mi media que ponga música de …».

### 7.4 GitHub (solo si cambias el código)
- El workflow `.github/workflows/docker.yml` compila, ejecuta la prueba simulada de Alexa y publica la imagen en ghcr.io.
- El paquete de ghcr.io debe ser **público** para que el NAS lo descargue sin credenciales.

---

## 8. Registro de cambios de infraestructura

- **2026-11:** primera versión con Tailscale Funnel (`mimusica.<tailnet>.ts.net`).
- **2026-12-07 (mañana):** cortes con Funnel (`MEDIA_ERROR_SERVICE_UNAVAILABLE`). Se añadió el corte tras 3 fallos seguidos.
- **2026-12-07:** se quitó Tailscale y se pasó a Pangolin.
  - Primero con `musica.yomagno.com` (dominio CNAME).
  - Se puso `network_mode: host` porque en la red Docker normal la app no podía validar la firma de Amazon (`fetch failed`).
- **2026-12-07:** para caber en los 5 dominios del plan gratuito de Pangolin, se creó la delegación NS `app.yomagno.com`.
  - Mi Música pasó a `musica.app.yomagno.com` y Navidrome a `navidrome.app.yomagno.com`.
  - En Amazon el endpoint usa la opción de certificado wildcard.
- **Queda sin usar:** en Cloudflare hay un túnel «mimusica» inactivo, de una prueba. Se puede borrar. Su token se compartió en un chat, así que **no lo reutilices**.

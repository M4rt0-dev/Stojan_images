# Stojan Vhallar · Álbum ilustrado

El catálogo base incluye 187 ilustraciones. Se publica sin instalar dependencias ni compilar código. Los botones **Subir fotos** y **Categorías** están en la parte superior. En pantallas pequeñas, busca el icono de carpeta con un signo **+**.

## Acceso al libro publicado

Abre el [menú de personajes](https://m4rt0-dev.github.io/Stojan_images/) y elige un álbum. Pulsa **Subir fotos**, **Categorías** o **Eliminar** e inicia sesión con el nombre de usuario y la contraseña de la cuenta editora. El usuario admite mayúsculas y minúsculas. La misma cuenta sirve para todos los álbumes. La sesión dura mientras esté abierta la página. Para terminar antes, pulsa **Cerrar sesión**.

Para cambiar la contraseña, cierra sesión y pulsa **Cambiar o recuperar contraseña**. Introduce el correo de edición y pulsa **Enviar correo de acceso**. Si recibes un botón **Sign in**, copia su enlace sin abrirlo y pégalo en el álbum. Si recibes un código, escríbelo en el mismo campo. Pulsa **Verificar correo**, elige una contraseña nueva y escríbela dos veces. Tras guardarla, inicia sesión con ella. El enlace solo sirve una vez y no da acceso directo al editor.

El proyecto publicado ya está configurado. Los apartados 1 y 2 explican cómo instalar otra copia con un proyecto propio.

## Qué se guarda y dónde

| Configuración | Quién ve las novedades | Dónde se guardan |
| --- | --- | --- |
| Con Supabase | Quien abra la web. Solo tu cuenta puede publicar cambios en el álbum compartido. | Fotos en Storage y categorías, títulos y asignaciones en la base de datos. |
| Con los dos campos de `config.js` vacíos | Solo tú, en el navegador y dirección donde las guardaste. | IndexedDB del navegador. Se pueden perder si borras sus datos o usas navegación privada. |

**Para que las subidas se vean desde otros dispositivos, configura Supabase antes de añadir tus fotos definitivas.** GitHub Pages sirve los archivos de la web. Las nuevas subidas se guardan en Supabase y aparecen en el libro sin tener que modificar el repositorio. Los dos modos son independientes. Las pruebas locales no se publican automáticamente.

## 1. Activa la edición compartida

1. Crea un proyecto nuevo y exclusivo para el álbum en [Supabase](https://supabase.com/dashboard). Mantén habilitada la Data API con el esquema `public`.
2. En **Authentication → Users → Add user → Create new user**, crea tu usuario con el mismo correo que utilizas en el panel de Supabase. Marca **Auto Confirm User**. Elige una contraseña exclusiva para el álbum y guárdala fuera del repositorio. Comprueba que solo hay un usuario confirmado en esta lista.
3. En **Authentication**, deja activo el acceso por correo y desactiva **Allow new users to sign up**. El libro solo necesita tu cuenta ya creada.
4. Para recibir un código numérico en lugar del enlace predeterminado, en **Authentication → Emails → Templates**, abre **Magic link** o **Magic link or OTP**. Sustituye el cuerpo por este fragmento y guarda. Haz lo mismo en **Confirm sign up** si aparece. Así recibirás un código que podrás escribir en el libro.

   ```html
   <h2>Álbum de Stojan</h2>
   <p>Tu código de acceso es <strong>{{ .Token }}</strong>.</p>
   <p>Si no lo has pedido, ignora este correo.</p>
   ```

5. En **SQL Editor → New query**, pega **todo** el contenido de [supabase.sql](supabase.sql) y pulsa **Run**. El script comprueba que existe un único usuario confirmado y le asigna la edición. Crea el álbum, sus permisos y el contenedor público `stojan-fotos`. Si detecta una configuración incompatible, cancela los cambios. No necesitas poner tu correo en el código.
6. En **Table Editor → stojan_editor**, establece el campo `login_name` de la fila del propietario. Usa de 3 a 32 letras sin tildes, números o guiones bajos. Este dato se guarda en Supabase.
7. Si instalas tu propia copia, sustituye el origen permitido en [album-login](supabase/functions/album-login/index.ts) por el de tu web, incluido `https://` y sin ruta. Con el proyecto enlazado desde la CLI de Supabase, ejecuta `supabase functions deploy album-login` desde la raíz del repositorio. La [configuración](supabase/config.toml) permite iniciar sesión sin una sesión previa. La función consulta la cuenta del propietario en el servidor y valida la contraseña con Supabase Auth. Las políticas de acceso siguen exigiendo que la sesión pertenezca al propietario y se haya iniciado con contraseña.
8. Copia la **Project URL** desde **Connect** y la **Publishable key** desde **Settings → API Keys**. Pégalas entre las comillas de [config.js](config.js). El resultado se parecerá a este ejemplo con datos ficticios.

   ```js
   window.STOJAN_CONFIG = {
     url: "https://tu-proyecto.supabase.co",
     key: "sb_publishable_TU_CLAVE_PUBLICABLE"
   };
   ```

**Protege tus claves.** El contenido de GitHub Pages se entrega al navegador. Usa únicamente la clave publicable. Nunca subas una clave `sb_secret_`, una clave `service_role`, contraseñas o códigos de acceso. La autorización se comprueba en Supabase con las políticas de seguridad por fila.

**Privacidad.** El contenido del libro, las categorías y los archivos subidos al contenedor público son descargables por cualquiera con acceso a sus enlaces. Los archivos se conservan completos, incluidos los metadatos que puedan contener. Revisa las fotos y elimina los datos que prefieras mantener privados antes de publicarlas.

## 2. Publica el libro en GitHub Pages

1. Descomprime el ZIP en el ordenador. Crea un repositorio vacío en GitHub, por ejemplo `stojan`.
2. Usa **Add file → Upload files** o el enlace para subir archivos en el repositorio vacío. Arrastra **todo el contenido descomprimido**, incluida la carpeta `datos` con sus 55 paquetes. Deja `index.html` y `config.js` directamente en la raíz. Evita subir el ZIP o una carpeta adicional que los envuelva. El archivo oculto `.nojekyll` permite que GitHub sirva los archivos directamente. Si tu navegador lo omite, puedes crearlo en GitHub con **Add file → Create new file** y una línea vacía.
3. Confirma los archivos en la rama `main`. En **Settings → Pages → Build and deployment**, elige **Deploy from a branch**, selecciona `main` y `/ (root)`, y pulsa **Save**.
4. Espera al despliegue. Abre el enlace que aparece en **Pages**. Para un repositorio llamado `stojan`, suele ser `https://TU-USUARIO.github.io/stojan/`.

Si ya publicaste en modo local, puedes editar después los dos campos de `config.js` en GitHub y confirmar el cambio. Espera al nuevo despliegue antes de usar la edición compartida.

## 3. Añade fotos y categorías

- **Subir fotos** abre el editor. En modo compartido, introduce tu usuario y contraseña de edición.
- En **Añadir a**, selecciona una categoría existente o pulsa **+ Nueva**. En **Elegir fotos**, selecciona uno o varios archivos. También puedes arrastrarlos. Se admiten JPG, PNG, GIF y WebP de hasta 10 MB por archivo. Puedes modificar los títulos y quitar archivos de la selección.
- Pulsa **Publicar en el libro** o, en modo local, **Guardar en el libro**. El libro se abrirá por la primera foto añadida. En otro dispositivo, abre o recarga la web para ver los cambios.
- Para organizar imágenes existentes, abre **Categorías**, busca el destino y pulsa **Del libro**. Filtra por origen, busca por título, marca las fotos y pulsa **Añadir a la categoría**. Una misma foto puede aparecer en varios capítulos sin duplicar el archivo. También puedes abrir la foto en grande y pulsar la carpeta con **+**.
- Desde **Categorías** puedes crear y renombrar tus categorías. La portada y los capítulos originales se conservan. **Mis fotos** es el destino predeterminado si subes desde la portada. Las categorías vacías aparecen en el índice y tendrán páginas cuando añadas imágenes.
- El botón de descarga del **Índice** crea un ZIP de todas las imágenes distintas, incluidas las nuevas. Es una copia de los archivos de imagen. Para conservar también las categorías y sus relaciones, guarda una copia de la fila de `stojan_album` y del contenedor `stojan-fotos` en Supabase.

## 4. Prueba rápida

1. Crea una categoría y sube una foto. Recarga la página y entra en esa categoría desde el índice.
2. En **Del libro**, añade una ilustración antigua a la misma categoría y comprueba que siga apareciendo en su capítulo inicial.
3. Si configuraste Supabase, abre el enlace del sitio en una ventana privada. Comprueba que se ven las dos fotos y que la edición exige iniciar sesión con la cuenta editora y su contraseña.

Para probar el sitio en tu ordenador antes de publicarlo, puedes abrir `index.html`. Si el navegador limita el almacenamiento de archivos locales, abre una terminal en la carpeta descomprimida, ejecuta `python -m http.server 8000 --bind 127.0.0.1` y entra en [http://127.0.0.1:8000/](http://127.0.0.1:8000/). En Windows también puedes usar `py -m http.server 8000 --bind 127.0.0.1`.

## Si algo falla

| Síntoma | Qué revisar |
| --- | --- |
| La página muestra **Modo local** | Verifica que los dos valores de `config.js` están guardados en la rama publicada. Recarga después del despliegue. |
| No llega el correo de recuperación | Comprueba spam, la plantilla y el usuario confirmado. El servicio de correo predeterminado de Supabase limita los envíos a miembros del equipo del proyecto y aplica límites de frecuencia. Para otras direcciones o uso habitual, configura SMTP propio. |
| La web dice que no encuentra el álbum | Revisa la URL, la clave publicable, la Data API y el resultado de ejecutar `supabase.sql` en el mismo proyecto. |
| Faltan ilustraciones originales | Comprueba la carpeta `datos`, respetando los nombres y las minúsculas. |
| Las fotos nuevas no se guardan | Comprueba la cuota, los límites del proyecto y la conexión. Un fallo en la nube no redirige el guardado al navegador. |
| Otra pestaña guardó antes | Cierra y abre el editor para recuperar la última versión. Vuelve a seleccionar los archivos pendientes. Si se cortó la conexión durante el guardado, recarga antes de repetir para evitar duplicados. |

El archivo `FUENTES.txt` recoge las licencias tipográficas. Las imágenes originales y sus miniaturas se cargan desde los paquetes de `datos`. Conserva los identificadores de `catalogo.js` para mantener los enlaces a las categorías.

## Documentación

[GitHub Pages](https://docs.github.com/es/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [Claves de Supabase](https://supabase.com/docs/guides/getting-started/api-keys) · [Códigos por correo](https://supabase.com/docs/guides/auth/auth-email-passwordless) · [Envío de correo y SMTP](https://supabase.com/docs/guides/auth/auth-smtp) · [Permisos de Storage](https://supabase.com/docs/guides/storage/security/access-control) · [Contenedores públicos](https://supabase.com/docs/guides/storage/buckets/fundamentals)

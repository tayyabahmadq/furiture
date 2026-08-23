export async function onRequestPost({ request, env }) {
  try {
    const formData = await request.formData();
    const file = formData.get('file');
    if (!file || typeof file === 'string') return Response.json({ error: 'No file provided' }, { status: 400 });

    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      return Response.json({ error: 'Invalid file type. Only JPG, PNG, WEBP allowed.' }, { status: 400 });
    }

    // Convert file to Base64 text
    const arrayBuffer = await file.arrayBuffer();
    const base64 = btoa(String.fromCharCode(...new Uint8Array(arrayBuffer)));
    const dataUrl = `data:${file.type};base64,${base64}`;

    const id = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO images (id, mime_type, data_url) VALUES (?, ?, ?)")
      .bind(id, file.type, dataUrl).run();

    return Response.json({ url: `/api/photos/${id}` });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
export async function onRequestGet({ params, env }) {
  try {
    const image = await env.DB.prepare("SELECT mime_type, data_url FROM images WHERE id = ?").bind(params.key).first();
    
    if (!image) return new Response('Photo not found', { status: 404 });

    // Extract the base64 part from the data URL
    const base64Data = image.data_url.split(',')[1];
    const binaryString = atob(base64Data);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }

    const headers = new Headers();
    headers.set('Content-Type', image.mime_type);
    headers.set('Cache-Control', 'public, max-age=31536000, immutable');

    return new Response(bytes, { headers });
  } catch (err) {
    return new Response('Error fetching photo', { status: 500 });
  }
}
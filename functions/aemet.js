export async function handler(event) {
  const id = event.queryStringParameters?.id;
  if (!id || !/^\d{5,7}$/.test(id)) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: "ID de playa no válido" })
    };
  }

  const apiKey = process.env.AEMET_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "Falta la variable AEMET_API_KEY en Netlify" })
    };
  }

  try {
    // Paso 1: pedir metadatos y URL de datos reales a AEMET
    const metaRes = await fetch(
      `https://opendata.aemet.es/opendata/api/prediccion/especifica/playa/${id}?api_key=${encodeURIComponent(apiKey)}`
    );
    if (!metaRes.ok) {
      return {
        statusCode: metaRes.status,
        body: JSON.stringify({ error: `AEMET HTTP ${metaRes.status}` })
      };
    }
    const meta = await metaRes.json();
    if (!meta.datos) {
      return {
        statusCode: 502,
        body: JSON.stringify({ error: meta.descripcion || "Sin URL de datos en AEMET" })
      };
    }

    // Paso 2: descargar el JSON final de la playa
    const dataRes = await fetch(meta.datos);
    const buffer = await dataRes.arrayBuffer();
    const text = new TextDecoder("iso-8859-15").decode(buffer);

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=1800" // caché 30 minutos
      },
      body: text
    };
  } catch (err) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: err.message })
    };
  }
}

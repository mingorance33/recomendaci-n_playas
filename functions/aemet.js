export async function handler(event) {
  const id = event.queryStringParameters?.id;
  if (!id || !/^\d{5,7}$/.test(id)) {
    return {
      statusCode: 400,
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ error: "ID de playa no válido" })
    };
  }

  const apiKey = process.env.AEMET_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ error: "Falta AEMET_API_KEY en Netlify" })
    };
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  try {
    let meta = null;
    let lastMetaError = "";

    for (let attempt = 0; attempt < 2; attempt++) {
      const metaRes = await fetch(
        `https://opendata.aemet.es/opendata/api/prediccion/especifica/playa/${id}?api_key=${encodeURIComponent(apiKey)}`,
        { headers: { Accept: "application/json" } }
      );
      const rawMeta = await metaRes.text();
      try {
        meta = JSON.parse(rawMeta);
      } catch {
        lastMetaError = `Respuesta no JSON (HTTP ${metaRes.status})`;
      }

      if (metaRes.ok && meta?.datos) break;
      lastMetaError = meta?.descripcion || `HTTP ${metaRes.status}`;
      if (attempt === 0) await sleep(500);
    }

    if (!meta?.datos) {
      return {
        statusCode: 502,
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          error: "Error al obtener los datos",
          stage: "meta",
          detail: lastMetaError,
          aemetEstado: meta?.estado ?? null
        })
      };
    }

    const dataRes = await fetch(meta.datos);
    if (!dataRes.ok) {
      return {
        statusCode: 502,
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          error: "Error al obtener los datos",
          stage: "datos",
          detail: `HTTP ${dataRes.status}`
        })
      };
    }

    const buffer = await dataRes.arrayBuffer();
    const contentType = dataRes.headers.get("content-type") || "";
    const charset = contentType.toLowerCase().includes("utf-8") ? "utf-8" : "iso-8859-15";
    const text = new TextDecoder(charset).decode(buffer);

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=1800"
      },
      body: text
    };
  } catch (err) {
    return {
      statusCode: 502,
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        error: "Error al obtener los datos",
        stage: "exception",
        detail: err.message
      })
    };
  }
}

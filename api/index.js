// Fichier: index.js
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { Pool } from 'pg'

const app = new Hono()

// Middleware pour gérer les requêtes CORS
app.use('/search', cors())

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
})

app.post('/search', async (c) => {
  try {
    const { query } = await c.req.json()

    if (!query || typeof query !== 'string') {
      // Retourne une erreur si la requête est invalide
      return c.json({ error: 'La requête est invalide.' }, 400);
    }

    // Recherche des utilisateurs (prenom, nom)
    const users = await pool.query(
      `SELECT id, prenom, nom, photo, badge_verified 
       FROM utilisateurs 
       WHERE prenom ILIKE $1 OR nom ILIKE $1`,
      [`%${query}%`]
    )

    const userResults = users.rows.map(user => ({
      type: 'user',
      ...user,
    }));

    // Recherche des vidéos (description)
    const videos = await pool.query(
      `SELECT 
         v.id, 
         v.url, 
         v.description, 
         v.date_creation, 
         v.thumbnail_url as "thumbnailUrl", 
         v.width, 
         v.height,
         v.view_count as "view_count",
         v.comment_count as "comment_count",
         json_build_object(
           'id', u.id,
           'prenom', u.prenom,
           'nom', u.nom,
           'photo', u.photo,
           'badge_verified', u.badge_verified
         ) AS utilisateur_id,
         json_build_object(
           'id', ca.id,
           'prenom', ca.prenom,
           'nom', ca.nom,
           'photo', ca.photo,
           'badge_verified', ca.badge_verified
         ) AS co_author_id
       FROM videos v
       INNER JOIN utilisateurs u ON v.utilisateur_id = u.id
       LEFT JOIN utilisateurs ca ON v.co_author_id = ca.id
       WHERE v.description ILIKE $1
       ORDER BY v.date_creation DESC`,
      [`%${query}%`]
    );

    const videoResults = videos.rows.map(video => ({
      type: 'video',
      ...video,
    }));

    // Fusionne les résultats et renvoie une seule réponse JSON
    // Si aucun résultat n'est trouvé, un tableau vide est renvoyé
    // ce qui est un comportement normal et attendu.
    return c.json([...userResults, ...videoResults]);

  } catch (err) {
    console.error('Erreur du serveur lors de la recherche :', err.message);
    return c.json({ error: 'Erreur du serveur lors de la recherche.' }, 500);
  }
})

export default app

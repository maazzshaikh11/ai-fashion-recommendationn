const express = require('express');
const axios = require('axios');
const { authenticateToken, pool } = require('../middleware/auth');

const router = express.Router();

// Get recommendations with pagination
router.get('/api/likes', authenticateToken, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 12;
    const offset = (page - 1) * limit;
    const category = req.query.category;
    const priceRange = req.query.price_range;

    // Build query with filters
    let query = `
      SELECT fi.id, fi.name, fi.category, fi.subcategory, fi.gender, fi.base_color,
             fi.image_url, fi.tags, fi.price_range, fi.style_score, fi.created_at
      FROM fashion_items fi
      WHERE 1=1
    `;
    const queryParams = [];
    let paramCount = 1;

    if (category && category !== 'all') {
      query += ` AND fi.category = $${paramCount}`;
      queryParams.push(category);
      paramCount++;
    }

    if (priceRange && priceRange !== 'all') {
      query += ` AND fi.price_range = $${paramCount}`;
      queryParams.push(priceRange);
      paramCount++;
    }

    query += ` ORDER BY fi.style_score DESC, fi.created_at DESC`;
    query += ` LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
    queryParams.push(limit, offset);

    const itemsResult = await pool.query(query, queryParams);

    // Get total count for pagination
    let countQuery = 'SELECT COUNT(*) FROM fashion_items WHERE 1=1';
    const countParams = [];
    let countParamNum = 1;

    if (category && category !== 'all') {
      countQuery += ` AND category = $${countParamNum}`;
      countParams.push(category);
      countParamNum++;
    }

    if (priceRange && priceRange !== 'all') {
      countQuery += ` AND price_range = $${countParamNum}`;
      countParams.push(priceRange);
      countParamNum++;
    }

    const countResult = await pool.query(countQuery, countParams);
    const totalItems = parseInt(countResult.rows[0].count);
    const totalPages = Math.ceil(totalItems / limit);

    res.json({
      items: itemsResult.rows.map(item => ({
        id: item.id,
        name: item.name,
        category: item.category,
        subcategory: item.subcategory,
        gender: item.gender,
        baseColor: item.base_color,
        imageUrl: item.image_url,
        tags: item.tags,
        priceRange: item.price_range,
        styleScore: parseFloat(item.style_score) || 0,
        createdAt: item.created_at
      })),
      pagination: {
        page,
        limit,
        totalItems,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    console.error('Get recommendations error:', error);
    res.status(500).json({ error: 'Failed to get recommendations' });
  }
});

// Get personalized recommendations via AI service
router.post('/generate', authenticateToken, async (req, res) => {
  try {
    const { gender, answers, limit = 12 } = req.body;

    if (!gender || !answers) {
      return res.status(400).json({ error: 'Gender and quiz answers are required' });
    }

    // Call FastAPI AI service
    const aiResponse = await axios.post(`${process.env.FASTAPI_URL}/api/ai/quiz/recommend`, {
      user_id: req.userId,
      gender,
      quiz_answers: answers,
      limit
    }, {
      timeout: 30000, 
      headers: {
        'Content-Type': 'application/json'
      }
    });

    // Store the recommendation request for analytics
    await pool.query(
      `INSERT INTO recommendations (user_id, items, score, created_at)
       VALUES ($1, $2, $3, CURRENT_TIMESTAMP)`,
      [req.userId, JSON.stringify(aiResponse.data.outfits), aiResponse.data.total_generated || 0]
    );

    res.json({
      recommendations: aiResponse.data.outfits || [],
      aestheticProfile: aiResponse.data.aesthetic_profile || [],
      styleDescription: aiResponse.data.style_description || '',
      totalGenerated: aiResponse.data.total_generated || 0,
      generatedAt: new Date().toISOString()
    });
  } catch (error) {
    console.error('Generate recommendations error:', error);
    
    // If AI service is down, fall back to basic recommendations
    if (error.code === 'ECONNREFUSED' || error.response?.status >= 500) {
      console.log('AI service unavailable, falling back to basic recommendations');
      
      try {
        const fallbackResult = await pool.query(
          `SELECT fi.id, fi.name, fi.category, fi.gender, fi.base_color,
                  fi.image_url, fi.tags, fi.price_range, fi.style_score
           FROM fashion_items fi
           WHERE ($1 = 'all' OR fi.gender = $1 OR fi.gender = 'unisex')
           ORDER BY RANDOM()
           LIMIT $2`,
          [req.body.gender, req.body.limit || 12]
        );

        return res.json({
          recommendations: fallbackResult.rows,
          aestheticProfile: ['Classic'],
          styleDescription: 'Basic recommendations (AI service temporarily unavailable)',
          totalGenerated: fallbackResult.rows.length,
          generatedAt: new Date().toISOString(),
          fallback: true
        });
      } catch (fallbackError) {
        console.error('Fallback error:', fallbackError);
        return res.status(500).json({ error: 'Recommendation service temporarily unavailable' });
      }
    }

    res.status(500).json({ error: 'Failed to generate recommendations' });
  }
});

module.exports = router;

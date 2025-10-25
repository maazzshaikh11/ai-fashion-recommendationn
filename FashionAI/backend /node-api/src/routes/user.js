const express = require('express');
const { body, validationResult } = require('express-validator');
const { authenticateToken, requireOwnership, pool } = require('../middleware/auth');

const router = express.Router();

// Get current user profile
router.get('/me', authenticateToken, async (req, res) => {
  try {
    const userResult = await pool.query(
      `SELECT u.id, u.email, u.first_name, u.last_name, u.profile_picture, u.gender, u.created_at,
              COUNT(DISTINCT qr.id) as quiz_count,
              COUNT(DISTINCT uo.id) FILTER (WHERE uo.is_saved = true) as saved_outfits,
              COUNT(DISTINCT uo2.id) FILTER (WHERE uo2.is_liked = true) as liked_outfits
       FROM users u
       LEFT JOIN quiz_results qr ON u.id = qr.user_id
       LEFT JOIN user_outfits uo ON u.id = uo.user_id
       LEFT JOIN user_outfits uo2 ON u.id = uo2.user_id
       WHERE u.id = $1
       GROUP BY u.id, u.email, u.first_name, u.last_name, u.profile_picture, u.gender, u.created_at`,
      [req.userId]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = userResult.rows[0];
    res.json({
      id: user.id,
      email: user.email,
      firstname: user.first_name,
      lastname: user.last_name,
      profilePicture: user.profile_picture,
      gender: user.gender,
      createdAt: user.created_at,
      stats: {
        quizCount: parseInt(user.quiz_count),
        savedOutfits: parseInt(user.saved_outfits),
        likedOutfits: parseInt(user.liked_outfits)
      }
    });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ error: 'Failed to get profile' });
  }
});

// Update user profile
router.put('/:id/profile', [
  authenticateToken,
  requireOwnership,
  body('firstname').optional().trim().notEmpty(),
  body('lastname').optional().trim().notEmpty(),
  body('profilePicture').optional().isURL(),
  body('gender').optional().isIn(['male', 'female', 'other'])
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const { firstname, lastname, email, password } = req.body;
    const userId = req.params.id;

    // Build update query dynamically
    const updates = [];
    const values = [];
    let paramCount = 1;

    if (firstname !== undefined) {
      updates.push(`first_name = $${paramCount}`);
      values.push(firstname);
      paramCount++;
    }
    
    if (lastname !== undefined) {
      updates.push(`last_name = $${paramCount}`);
      values.push(lastname);
      paramCount++;
    }
    
    if (profilePicture !== undefined) {
      updates.push(`profile_picture = $${paramCount}`);
      values.push(profilePicture);
      paramCount++;
    }
    
    if (gender !== undefined) {
      updates.push(`gender = $${paramCount}`);
      values.push(gender);
      paramCount++;
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    // Add updated_at
    updates.push(`updated_at = CURRENT_TIMESTAMP`);
    values.push(userId);

    const query = `
      UPDATE users 
      SET ${updates.join(', ')}
      WHERE id = $${paramCount}
      RETURNING id, email, first_name, last_name, profile_picture, gender, updated_at
    `;

    const result = await pool.query(query, values);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = result.rows[0];
    res.json({
      message: 'Profile updated successfully',
      user: {
        id: user.id,
        email: user.email,
        firstname: user.first_name,
        lastname: user.last_name,
        profilePicture: user.profile_picture,
        gender: user.gender,
        updatedAt: user.updated_at
      }
    });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

// Get user's quiz/styling history
router.get('/:id/history', [authenticateToken, requireOwnership], async (req, res) => {
  try {
    const userId = req.params.id;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const offset = (page - 1) * limit;

    // Get quiz history
    const quizHistory = await pool.query(
      `SELECT id, gender, answers, aesthetic_profile, score, created_at
       FROM quiz_results 
       WHERE user_id = $1 AND is_completed = true
       ORDER BY created_at DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );

    // Get recent outfit interactions
    const outfitHistory = await pool.query(
      `SELECT uo.id, uo.name, uo.description, uo.is_liked, uo.is_saved, uo.created_at,
              sh.action_type, sh.created_at as interaction_date
       FROM user_outfits uo
       LEFT JOIN style_history sh ON uo.id = sh.outfit_id
       WHERE uo.user_id = $1
       ORDER BY uo.created_at DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );

    res.json({
      quizHistory: quizHistory.rows.map(quiz => ({
        id: quiz.id,
        gender: quiz.gender,
        answers: quiz.answers,
        aestheticProfile: quiz.aesthetic_profile,
        score: quiz.score,
        createdAt: quiz.created_at
      })),
      outfitHistory: outfitHistory.rows.map(outfit => ({
        id: outfit.id,
        name: outfit.name,
        description: outfit.description,
        isLiked: outfit.is_liked,
        isSaved: outfit.is_saved,
        createdAt: outfit.created_at,
        interactionType: outfit.action_type,
        interactionDate: outfit.interaction_date
      })),
      pagination: {
        page,
        limit,
        hasMore: quizHistory.rows.length === limit
      }
    });
  } catch (error) {
    console.error('Get history error:', error);
    res.status(500).json({ error: 'Failed to get history' });
  }
});

module.exports = router;

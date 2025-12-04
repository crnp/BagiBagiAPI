const express = require('express');
const crypto = require('crypto');
const app = express();

app.use(express.json());

// Store recent donations in memory
let recentDonations = [];

// Get webhook token from environment variable (set in Render dashboard)
const WEBHOOK_TOKEN = process.env.WEBHOOK_TOKEN || 'your_webhook_token_here';

if (WEBHOOK_TOKEN === 'your_webhook_token_here') {
    console.warn('⚠️ WARNING: Using default webhook token! Set WEBHOOK_TOKEN environment variable.');
}

// Validate signature from bagibagi
function isValidSignature(body, webhookToken, signature) {
    if (!signature) {
        return false;
    }
    
    try {
        const generatedSignature = crypto
            .createHmac('sha256', webhookToken)
            .update(JSON.stringify(body))
            .digest('hex');
        
        return crypto.timingSafeEqual(
            Buffer.from(signature, 'hex'),
            Buffer.from(generatedSignature, 'hex')
        );
    } catch (error) {
        console.error('Signature validation error:', error);
        return false;
    }
}

// Health check endpoint (for uptime monitoring)
app.get('/', (req, res) => {
    res.json({ 
        status: 'ok',
        uptime: process.uptime(),
        donations_stored: recentDonations.length,
        message: 'Bagibagi webhook server is running'
    });
});

// Ping endpoint to keep service awake
app.get('/ping', (req, res) => {
    res.json({ 
        status: 'alive',
        timestamp: new Date().toISOString()
    });
});

// Endpoint to receive bagibagi webhooks
app.post('/bagibagi', (req, res) => {
    const signature = req.headers['x-bagibagi-signature'];
    const body = req.body;
    
    console.log('Received webhook request');
    console.log('Headers:', req.headers);
    console.log('Body:', body);
    
    // Validate the signature
    if (!isValidSignature(body, WEBHOOK_TOKEN, signature)) {
        console.log('❌ Invalid signature!');
        console.log('Received signature:', signature);
        return res.status(401).json({ error: 'Invalid signature' });
    }
    
    console.log('✅ Signature validated');
    
    // Log the donation data
    console.log('=== NEW DONATION ===');
    console.log('Transaction ID:', body.transaction_id);
    console.log('Name:', body.name);
    console.log('Amount:', body.amount);
    console.log('Message:', body.message);
    console.log('Media Share URL:', body.mediaShareUrl);
    console.log('Created At:', body.created_at);
    console.log('==================');
    
    // Store donation for Roblox to retrieve
    const donation = {
        ...body,
        timestamp: Date.now()
    };
    
    recentDonations.push(donation);
    
    // Keep only last 50 donations
    if (recentDonations.length > 50) {
        recentDonations = recentDonations.slice(-50);
    }
    
    res.status(200).json({ 
        success: true,
        message: 'Donation received',
        transaction_id: body.transaction_id
    });
});

// Endpoint for Roblox to poll donations
app.get('/donations', (req, res) => {
    console.log('Donations polled - Count:', recentDonations.length);
    res.json({ 
        donations: recentDonations,
        count: recentDonations.length
    });
});

// Endpoint to clear processed donations
app.post('/donations/clear', (req, res) => {
    const { transaction_id } = req.body;
    
    if (!transaction_id) {
        return res.status(400).json({ error: 'transaction_id required' });
    }
    
    const beforeCount = recentDonations.length;
    recentDonations = recentDonations.filter(d => d.transaction_id !== transaction_id);
    const afterCount = recentDonations.length;
    
    console.log(`Cleared donation ${transaction_id} - Removed: ${beforeCount - afterCount}`);
    
    res.json({ 
        success: true,
        removed: beforeCount - afterCount
    });
});

// Clear all donations (useful for testing)
app.post('/donations/clear-all', (req, res) => {
    const count = recentDonations.length;
    recentDonations = [];
    console.log(`Cleared all ${count} donations`);
    res.json({ 
        success: true,
        cleared: count
    });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log('🚀 Webhook server started!');
    console.log(`📡 Server running on port ${PORT}`);
    console.log(`🔗 Bagibagi webhook URL: https://your-domain.onrender.com/bagibagi`);
    console.log(`🔑 Webhook token: ${WEBHOOK_TOKEN === 'your_webhook_token_here' ? 'NOT SET' : 'SET'}`);
});
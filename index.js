import express from 'express';
import qr from 'qr-image';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

// Create qr_codes folder if it doesn't exist
const qrDir = path.join(__dirname, 'qr_codes');
if (!fs.existsSync(qrDir)) fs.mkdirSync(qrDir);

// Create CSV file if it doesn't exist (with headers)
const csvPath = path.join(qrDir, 'url_history.csv');
if (!fs.existsSync(csvPath)) {
    fs.writeFileSync(csvPath, 'Timestamp,URL,QR_Code_Filename\n');
}

// Middleware
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));
app.use('/qr_codes', express.static(qrDir));

// Set view engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Helper function to append URL to CSV
function appendToCSV(timestamp, url, filename) {
    const csvLine = `${timestamp},${url},${filename}\n`;
    fs.appendFileSync(csvPath, csvLine);
}

// ROUTE 1: Show homepage
app.get('/', (req, res) => {
    res.render('index', { qrImage: null, url: null, error: null });
});

// ROUTE 2: Generate QR code (doesn't save image, just generates for download)
app.post('/generate', (req, res) => {
    const { url } = req.body;
    
    if (!url) {
        return res.render('index', { 
            qrImage: null, 
            url: null, 
            error: 'Please enter a URL' 
        });
    }
    
    const timestamp = Date.now();
    const fileName = `qr_${timestamp}.png`;
    const filePath = path.join(qrDir, fileName);
    
    // Generate QR code as PNG
    const qr_svg = qr.image(url, { type: 'png' });
    const writeStream = fs.createWriteStream(filePath);
    qr_svg.pipe(writeStream);
    
    writeStream.on('finish', () => {
        // Save to CSV history
        appendToCSV(timestamp, url, fileName);
        
        // Show the generated QR with download option
        res.render('index', {
            qrImage: `/qr_codes/${fileName}`,
            url: url,
            error: null,
            filename: fileName
        });
    });
    
    writeStream.on('error', (err) => {
        res.render('index', {
            qrImage: null,
            url: null,
            error: 'Error generating QR code'
        });
    });
});

// ROUTE 3: Download QR code (and optionally delete after download)
app.get('/download/:filename', (req, res) => {
    const filepath = path.join(qrDir, req.params.filename);
    if (fs.existsSync(filepath)) {
        res.download(filepath, req.params.filename, (err) => {
            if (err) {
                console.error('Download error:', err);
            }
            // Optional: Delete the file after download to save space
            // fs.unlinkSync(filepath);
        });
    } else {
        res.status(404).send('File not found');
    }
});

// ROUTE 4: View history (optional - shows all generated URLs)
app.get('/history', (req, res) => {
    fs.readFile(csvPath, 'utf8', (err, data) => {
        if (err) {
            return res.status(500).send('Error reading history');
        }
        
        const lines = data.trim().split('\n');
        const headers = lines[0].split(',');
        const history = lines.slice(1).map(line => {
            const values = line.split(',');
            return {
                timestamp: values[0],
                url: values[1],
                filename: values[2]
            };
        });
        
        res.render('history', { history });
    });
});

app.listen(PORT, () => {
    console.log(`🚀 Server running at http://localhost:${PORT}`);
    console.log(`📊 CSV History file: ${csvPath}`);
});
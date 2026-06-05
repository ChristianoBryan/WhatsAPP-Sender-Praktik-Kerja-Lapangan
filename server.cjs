global.crypto = require('crypto').webcrypto

const readline = require('readline')
const express = require('express')
const cors = require('cors')
const qrcodeImage = require('qrcode')
const database = require('./database.cjs')
const path = require("path")

const app = express()
const PORT = 3000

app.use(cors())
app.use(express.json())
app.use(express.static('public'))

let qrCodeData = null
let isConnected = false

const makeWASocket = require('@whiskeysockets/baileys').default
const { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, newLTHashState } = require('@whiskeysockets/baileys')
const qrcode = require('qrcode-terminal')
const pino = require('pino')

/*const jam = tanggalSekarang.getHours(); // 0-23
const menit = tanggalSekarang.getMinutes(); // 0-59
const detik = tanggalSekarang.getSeconds(); // 0-59
const hari = tanggalSekarang.getDate(); // 1-31
const bulan = tanggalSekarang.getMonth() + 1; // 0-11 (Januari = 0)
const tahun = tanggalSekarang.getFullYear(); // 2026*/

//localhost:3000/api/sendmessage?phone=6281315460980&message=testing

//rm -r session

//message, pisah js,html, pagination halaman not sent

let sock = null
let isConnecting = false

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
})

async function sendMessage(nomor, pesan) {
  if (!global.sock) {
    throw new Error('WhatsApp belum terhubung')
  }

  const jid = nomor.endsWith('@s.whatsapp.net')
    ? nomor
    : `${nomor}@s.whatsapp.net`

  await global.sock.sendMessage(jid, { text: pesan })
}

function showMenu() {
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━')
  console.log('WHATSAPP SENDER')
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━')

  rl.question('Nomor tujuan (contoh: 6281234567890): ', (nomor) => {
    if (!nomor) {
      console.log('Nomor tidak boleh kosong!')
      return showMenu()
    }

    rl.question('Masukkan pesan yang ingin dikirim: ', async (pesan) => {
      if (!pesan) {
        console.log('Pesan tidak boleh kosong!')
        return showMenu()
      }

      console.log('\nMengirim pesan...')
      await sendMessage(nomor, pesan)

      rl.question('\nKirim pesan lagi? (y/n): ', (jawaban) => {
        if (jawaban.toLowerCase() === 'y') {
          showMenu()
        } else {
          console.log('Exited from Menu')
          process.exit(0)
        }
      })
    })
  })
}

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('session')
  const { version } = await fetchLatestBaileysVersion()

  const sock = makeWASocket({
    version,
    auth: state,
    browser: ['WhatsApp Sender', 'Chrome', '1.0.0'],
    printQRInTerminal: false,
    logger: pino({ level: 'silent' }),
    markOnlineOnConnect: true,
    syncFullHistory: false,
  })

  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', async (update) => {
    const { connection, qr, lastDisconnect } = update

    if (qr) {
      console.log('QR Code :')
      qrCodeData = await qrcodeImage.toDataURL(qr)
      qrcode.generate(qr, { small: true })
    }

    if (connection === 'open') {
      console.log('✅ WHATSAPP TERHUBUNG')
      isConnected = true
      qrCodeData = null
    }

    if (connection === 'close') {
      const reason = lastDisconnect?.error?.output?.statusCode
      console.log('❌ KONEKSI TERTUTUP, REASON:', reason)
      isConnected = false

      if (reason !== DisconnectReason.loggedOut) {
        setTimeout(() => start(), 3000)
      }
    }
  })

  global.sock = sock

  process.stdin.resume()
}

process.on('unhandledRejection', (err) => {
  console.error('Unhandled Error:', err.message)
})

console.log('Memulai WhatsApp Sender...')
app.get('/api/qr', (req, res) => {
  if (isConnected) {
    return res.json({
      connected: true,
      phone: global.sock?.user?.id.split(':')[0]
    })
  }

  if (qrCodeData) {
    return res.json({
      connected: false,
      qr: qrCodeData
    })
  }

  res.json({
    connected: false,
    message: 'Generating QR...'
  })
})

app.get('/api/status', (req, res) => {
  res.json({
    connected: isConnected,
    phone: isConnected ? global.sock?.user?.id.split(':')[0] : null
  })
})

app.post('/api/send', async (req, res) => {
  const { phone, message, action } = req.body
  if (action === 'send') {
    await database.query(
      'INSERT INTO messages (nomorWA, message) VALUES (?, ?)',
      [phone, message]
    )
  }

  try {
    if (!isConnected) {
      return res.status(400).json({
        success: false,
        error: 'WhatsApp belum tersambung'
      })
    }

    if (!phone || !message) {
      return res.status(400).json({
        success: false,
        error: 'Phone dan Message harus terisi'
      })
    }

    const jid = phone.includes('@s.whatsapp.net')
      ? phone
      : `${phone}@s.whatsapp.net`

    await sendMessage(phone, message)

    await database.query(
      'UPDATE messages SET status=? WHERE nomorWA=? AND message=?',
      ['sent', phone, message]
    )

    res.json({
      success: true,
      message: 'Pesan Dikirim'
    })

  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    })
  }
})

app.get('/messages', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = 5;
    const offset = (page - 1) * limit;

    const [rows] = await database.query(
      `SELECT id, nomorWA, message, status, waktu
       FROM messages
       WHERE LOWER(TRIM(status)) = 'sent'
       ORDER BY waktu DESC
       LIMIT ? OFFSET ?`,
      [limit, offset]
    );

    const [[total]] = await database.query(
      'SELECT COUNT(*) AS total FROM messages'
    );

    res.json({
      data: rows,
      currentPage: page,
      totalPages: Math.ceil(total.total / limit)
    });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/messages/not-sent', async (req, res) => {
  try {
    const page = Number(req.query.page) || 1;
    const limit = 3;
    const offset = (page - 1) * limit;

    const [rows] = await database.query(
      `SELECT nomorWA, message, status, waktu
       FROM messages
       WHERE LOWER(TRIM(status)) = 'not sent'
       ORDER BY waktu DESC
       LIMIT ? OFFSET ?`,
      [limit, offset]
    );

    const [[total]] = await database.query(
      `SELECT COUNT(*) AS total FROM messages 
      WHERE LOWER(TRIM(status)) = 'not sent'`
    );

    res.json({
      data: rows,
      currentPage: page,
      totalPages: Math.ceil(total.total / limit)
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/sendmessage', async (req, res) => {
  try {
    const phone = req.query.phone;
    const message = req.query.message;

    if (!phone || !message) {
      return res.status(400).json({
        error: 'nomor wa dan message wajib diisi'
      });
    }

    const [existing] = await database.query(
      'SELECT id FROM messages WHERE nomorWA=? AND message=?',
      [phone, message]
    );

    if (existing.length === 0) {
      await database.query(
        'INSERT INTO messages (nomorWA, message) VALUES (?, ?)',
        [phone, message]
      );
    }

    await sendMessage(phone, message);

    await database.query(
      'UPDATE messages SET status=? WHERE nomorWA=? AND message=?',
      ['sent', phone, message]
    )

    res.json({
      success: true,
      phone,
      message
    });

  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    })
  }
});

app.delete('/messages/:id', async (req, res) => {
  try {
    const messageId = req.params.id;
    if (!messageId || messageId === 'null' || messageId === 'undefined') {
      return res.status(400).json({
        success: false,
        error: 'Invalid ID'
      });
    }

    await database.query(
      'DELETE FROM messages WHERE id = ?',
      [parseInt(messageId)]
    );

    res.json({ success: true, message: 'Message deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: err.message });
  }
});

app.use(express.static(path.join(__dirname)))
app.use('/src', express.static(path.join(__dirname, 'src')))
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"))
})

app.listen(PORT, () => {
  console.log(`Web: http://localhost:${PORT}`)
})

start()
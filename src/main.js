const form = document.getElementById('waForm')

form.addEventListener('submit', async (e) => {
  e.preventDefault()
  
  const status = document.getElementById('status')
  const phone = document.getElementById('phone').value
  const messageElement = document.getElementById('message')
  const isiPesan = messageElement.value

  status.style.display = 'block'
  status.className = ''
  status.textContent = 'Mengirim pesan...'

  try {
    const response = await fetch('http://localhost:3000/api/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        phone: phone,
        message: isiPesan,
        action: 'send'
      })
    })

    const data = await response.json()

    if (data.success) {
      status.style.display = 'block'
      status.className = 'success'
      status.textContent = '✅ Pesan berhasil dikirim!'
      messageElement.value = ''
      loadMessages()
    } else {
      status.style.display = 'block'
      status.className = 'error'
      status.textContent = '❌ Gagal: ' + data.error
      loadNotSentMessages()
    }

  } catch (error) {
    status.className = 'error'
    status.textContent = '❌ Error: ' + error.message
    loadNotSentMessages()
  }
})

async function checkConnectionStatus() {
  try {
    const res = await fetch('/api/status')
    const data = await res.json()
    const statusDiv = document.getElementById('connectionStatus')
    const statusIndicator = document.getElementById('statusIndicator')
    const statusText = document.getElementById('statusText')

    if (data.connected) {
      statusDiv.className = 'connected'
      statusIndicator.textContent = '🟢'
      statusText.textContent = `WhatsApp Terhubung${data.phone ? ' — ' + data.phone : ''}`
    } else {
      statusDiv.className = 'disconnected'
      statusIndicator.textContent = '🔴'
      statusText.textContent = 'WhatsApp Tidak Terhubung'
    }
  } catch (error) {
    const statusDiv = document.getElementById('connectionStatus')
    statusDiv.className = 'disconnected'
    document.getElementById('statusIndicator').textContent = '🔴'
    document.getElementById('statusText').textContent = 'Gagal mengecek koneksi'
  }
}

checkConnectionStatus()
setInterval(checkConnectionStatus, 10000)

let currentPage = 1;

async function loadMessages(page = 1) {
  currentPage = page;
  const res = await fetch(`http://localhost:3000/messages?page=${page}`);
  const json = await res.json();
  const totalPages = json.totalPages;

  const tbody = document.getElementById('messageList');
  tbody.innerHTML = '';

  const limit = 5;
  const startNumber = (page - 1) * limit;

  json.data.forEach((row, index) => {
    const rowNumber = startNumber + index + 1;
    const tr = document.createElement('tr');
    tr.id = `message-row-${rowNumber}`;
    tr.dataset.id = row.id;
    tr.innerHTML = `
      <td>${rowNumber}</td>
      <td>${row.nomorWA}</td>
      <td class="pesanTerkirim" title="${row.message}">${row.message}</td>
      <td>${row.status}</td>
      <td>${new Date(row.waktu).toLocaleString()}</td>
    `;
    tbody.appendChild(tr);
  });

  renderPagination(totalPages, json.currentPage, 'all');
  renderPageNumber(page, totalPages);
}

async function loadNotSentMessages(page = 1) {
  const res = await fetch(`http://localhost:3000/messages/not-sent?page=${page}`);
  const json = await res.json();
  const totalPages = json.totalPages;

  const tbody = document.getElementById('notSentMessageList');
  tbody.innerHTML = '';

  json.data.forEach(row => {
    tbody.innerHTML += `
      <tr>
        <td>${row.nomorWA}</td>
        <td class="pesanTidakTerkirim" title="${row.message}">${row.message}</td>
        <td>
          <span class="status ${row.status}">
            ${row.status}
          </span>
        </td>
        <td>
          <button class="kirimUlang" onclick="resendMessage('${row.nomorWA}', '${row.message}')">
            Kirim Ulang
          </button>
        </td>
      </tr>
    `;
  });
  renderPagination(json.totalPages, json.currentPage, 'notSent');
  renderPageNumberNotSent(page, totalPages);
}

async function resendMessage(phone, message) {
  const resendStatus = document.getElementById('resendStatus');

  resendStatus.style.display = 'block';
  resendStatus.className = '';
  resendStatus.textContent = `Mengirim ulang pesan ke ${phone}...`;

  try {
    const response = await fetch('http://localhost:3000/api/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        phone: phone,
        message: message,
        action: 'resend' 
      })
    });

    const data = await response.json();

    if (data.success) {
      resendStatus.style.display = 'block';
      resendStatus.className = 'success';
      resendStatus.textContent = '✅ Pesan berhasil dikirim ulang!';
      
      loadMessages();
      loadNotSentMessages();
    } else {
      resendStatus.style.display = 'block';
      resendStatus.className = 'error';
      resendStatus.textContent = 'Gagal: ' + data.error;
    }

  } catch (error) {
    resendStatus.className = 'error';
    resendStatus.textContent = 'Error: ' + error.message;
  }
}

function renderPageNumber(currPage, totPages){
  const halaman = document.getElementById('halamanSekarang');
  const halamanMax = document.getElementById('halamanMax');
  halaman.textContent = currPage;
  halamanMax.textContent = totPages;
}

function renderPageNumberNotSent(currPage, totPages){
  const halaman = document.getElementById('halamanSekarangNotSent');
  const halamanMax = document.getElementById('halamanMaxNotSent');
  halaman.textContent = currPage;
  halamanMax.textContent = totPages;
}

function renderPagination(totalPages, current, mode) {
  const div = document.getElementById(
    mode === 'notSent' ? 'paginationNotSent' : 'pagination'
  );
  div.innerHTML = '';

  const loadFunc = mode === 'notSent' ? 'loadNotSentMessages' : 'loadMessages';
  const renderFunc = mode === 'notSent' ? 'renderPageNumberNotSent' : 'renderPageNumber';
  
  div.innerHTML += `
    <button 
      onclick="${loadFunc}(${1}); ${renderFunc}(${1}, ${totalPages})" 
      ${current === 1 || totalPages === 0 ? 'disabled' : ''}>
      &lt&lt&lt;
    </button>
  `;

  div.innerHTML += `
    <button 
      onclick="${loadFunc}(${current - 1});  ${renderFunc}(${current - 1}, ${totalPages})" 
      ${current === 1 || totalPages === 0 ? 'disabled' : ''}>
      &lt;
    </button>
  `;

  div.innerHTML += `
    <button 
      onclick="${loadFunc}(${current + 1});  ${renderFunc}(${current + 1}, ${totalPages})" 
      ${current === totalPages || totalPages === 0  ? 'disabled' : ''}>
      &gt;
    </button>
  `;
  
  div.innerHTML += `
    <button 
      onclick="${loadFunc}(${totalPages});  ${renderFunc}(${totalPages}, ${totalPages})"
      ${current === totalPages || totalPages === 0  ? 'disabled' : ''}>
      &gt&gt&gt;
    </button>
  `;
}

document.getElementById('hapusPesan').addEventListener('click', deleteMessageFromUI);

async function deleteMessageFromUI() {
  const fromInput = document.getElementById('deleteFrom').value;
  const toInput = document.getElementById('deleteTo').value;
  
  if ((fromInput && !toInput) || (!fromInput && !toInput) || (!fromInput && toInput)) {
    alert('Silahkan isi kedua form');
    return;
  }
  
  const from = parseInt(fromInput);
  const to = parseInt(toInput);
  
  if (from > to) {
    alert('Nomor Dari harus lebih kecil atau sama dengan Sampai');
    return;
  }

  const yakin = confirm(`Yakin ingin menghapus pesan dari ${from} sampai ${to}?`);
  if (!yakin) return;

  const limit = 5;
  const startPage = Math.ceil(from / limit);
  const endPage = Math.ceil(to / limit);
  
  let idsToDelete = [];
  
  for (let page = startPage; page <= endPage; page++) {
    try {
      const res = await fetch(`http://localhost:3000/messages?page=${page}`);
      const json = await res.json();
      
      json.data.forEach((row, index) => {
        const rowNumber = (page - 1) * limit + index + 1;
        
        if (rowNumber >= from && rowNumber <= to) {
          idsToDelete.push(row.id);
        }
      });
    } catch (error) {
      console.error('Error fetching page:', error);
    }
  }
  
  let deletedCount = 0;
  
  for (const id of idsToDelete) {
    try {
      const response = await fetch(`http://localhost:3000/messages/${id}`, {
        method: 'DELETE'
      });
      
      const data = await response.json();
      
      if (data.success) {
        deletedCount++;
      }
    } catch (error) {
      console.error('Delete error:', error);
    }
  }
  loadMessages();
  if (deletedCount > 0) {
      alert(`${deletedCount} baris dihapus dari database`)
      
      document.getElementById('deleteFrom').value = '';
      document.getElementById('deleteTo').value = '';
  }
}

async function getUnsentMessages() {
  const response = await fetch('/messages/not-sent');
  if (!response.ok) {
    throw new Error('Failed to fetch unsent messages');
  }
  const result = await response.json();
  console.log('API Response:', result);
  return result.data;
}

let runCount = 0;

let intervalID = setInterval(async () => {
  runCount++;
  console.log(`Interval no #${runCount}, waktu : ${new Date().toLocaleTimeString()}`);
  const unsentMessages = await getUnsentMessages();
  console.log('Unsent messages:', unsentMessages);

  if (unsentMessages.length === 0) {
    return;
  }

  console.log(`Mengirim ulang ${unsentMessages.length} pesan`);

  for (const msg of unsentMessages) {
    try {
      await resendMessage(msg.nomorWA, msg.message);
      console.log(`Sent to ${msg.nomorWA}`);
    } catch (err) {
      console.error("Resend failed:", msg.id, err.message);
    }
  }
}, 30000);

window.loadMessages = loadMessages
window.loadNotSentMessages = loadNotSentMessages
window.resendMessage = resendMessage
window.deleteMessageFromUI = deleteMessageFromUI

document.addEventListener('DOMContentLoaded', () => {
  loadMessages();
  loadNotSentMessages();
});
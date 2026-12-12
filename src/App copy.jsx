
import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import './App.css'

function App() {
  const [loggedIn, setLoggedIn] = useState(false)
  const [currentUser, setCurrentUser] = useState(null)
  const [studyPartner, setStudyPartner] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authBusy, setAuthBusy] = useState(false)
  const [isRegister, setIsRegister] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [studentName, setStudentName] = useState('Putri')
  const [activeMenu, setActiveMenu] = useState('Dashboard')

  const [profile, setProfile] = useState({
    name: 'Putri',
    university: 'Universitas Bangka Belitung',
    major: 'Matematika',
    semester: '2',
    subject: 'Teori Peluang',
    topic: 'Distribusi Peluang',
    method: 'Diskusi Online',
  })

  const [partners, setPartners] = useState([])
  const [partnerRequests, setPartnerRequests] = useState({})
  const [incomingRequests, setIncomingRequests] = useState([])
  const [acceptedPartners, setAcceptedPartners] = useState([])
  const [partnersLoading, setPartnersLoading] = useState(false)
  const [partnerActionBusy, setPartnerActionBusy] = useState(false)
  const [partnerLoadError, setPartnerLoadError] = useState('')

  const [schedules, setSchedules] = useState([])

  const [scheduleForm, setScheduleForm] = useState({
    title: '',
    date: '',
    time: '',
    mode: 'Online',
  })

  const [seconds, setSeconds] = useState(25 * 60)
  const [timerRunning, setTimerRunning] = useState(false)
  const [chatMessages, setChatMessages] = useState([])
  const [chatInput, setChatInput] = useState('')

  const [studyRooms, setStudyRooms] = useState([])
  const [selectedRoom, setSelectedRoom] = useState(null)
  const [roomPartner, setRoomPartner] = useState(null)
  const [roomsLoading, setRoomsLoading] = useState(false)
  const [roomError, setRoomError] = useState('')
  const [chatLoading, setChatLoading] = useState(false)


  async function loadUserData(authUser) {
    if (!authUser) return

    const { data: profileRow, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle()

    if (profileError) {
      console.error('Gagal mengambil profil:', profileError.message)
      alert('Gagal mengambil profil: ' + profileError.message)
      return
    }

    let savedProfile = profileRow
    if (!savedProfile) {
      const newProfile = {
        id: authUser.id,
        full_name: authUser.user_metadata?.full_name || profile.name || 'Mahasiswa',
        university: profile.university,
        major: profile.major,
        semester: Number(profile.semester) || 1,
        study_method: profile.method,
      }
      const { data, error } = await supabase
        .from('profiles')
        .insert(newProfile)
        .select()
        .single()
      if (error) {
        console.error('Gagal membuat profil:', error.message)
        alert('Akun berhasil masuk, tetapi profil belum tersimpan: ' + error.message)
        return
      }
      savedProfile = data
    }

    const { data: preferences, error: preferenceError } = await supabase
      .from('study_preferences')
      .select('*')
      .eq('user_id', authUser.id)
      .order('id', { ascending: true })
      .limit(1)

    if (preferenceError) console.error('Gagal mengambil preferensi:', preferenceError.message)
    const preference = preferences?.[0]

    const nextProfile = {
      name: savedProfile.full_name || 'Mahasiswa',
      university: savedProfile.university || '',
      major: savedProfile.major || '',
      semester: String(savedProfile.semester || 1),
      subject: preference?.course || '',
      topic: preference?.topic || '',
      method: savedProfile.study_method || 'Diskusi Online',
    }
    setProfile(nextProfile)
    setStudentName(nextProfile.name)

    const { data: scheduleRows, error: scheduleError } = await supabase
      .from('study_schedules')
      .select('*')
      .eq('user_id', authUser.id)
      .order('schedule_date', { ascending: true })
    if (scheduleError) {
      console.error('Gagal mengambil jadwal:', scheduleError.message)
    } else {
      setSchedules(scheduleRows.map((row) => ({
        id: row.id,
        title: row.title,
        date: row.schedule_date,
        time: row.schedule_time || '00:00',
        mode: row.mode || 'Online',
      })))
    }
  }


  useEffect(() => {
    let isMounted = true

    async function checkSession() {
      try {
        const { data, error } = await supabase.auth.getSession()

        if (error) {
          throw error
        }

        if (!isMounted) return

        const user = data.session?.user || null

        setCurrentUser(user)
        setLoggedIn(Boolean(user))

        if (user) {
          await loadUserData(user)
        }
      } catch (error) {
        console.error('Gagal memeriksa sesi login:', error)
      } finally {
        if (isMounted) {
          setAuthLoading(false)
        }
      }
    }

    checkSession()

    return () => {
      isMounted = false
    }
  }, [])

  async function loadPartners() {
    if (!currentUser) {
      setPartners([])
      setIncomingRequests([])
      return
    }

    setPartnersLoading(true)
    setPartnerLoadError('')

    const { data: profileRows, error: profilesError } = await supabase
      .from('profiles')
      .select('id, full_name, university, major, semester, study_method')
      .neq('id', currentUser.id)

    if (profilesError) {
      setPartnerLoadError('Gagal mengambil daftar mahasiswa: ' + profilesError.message)
      setPartnersLoading(false)
      return
    }

    const { data: preferenceRows, error: preferencesError } = await supabase
      .from('study_preferences')
      .select('user_id, course, topic')

    if (preferencesError) {
      setPartnerLoadError('Gagal mengambil preferensi belajar: ' + preferencesError.message)
      setPartnersLoading(false)
      return
    }

    const { data: requestRows, error: requestsError } = await supabase
      .from('partner_requests')
      .select('id, sender_id, receiver_id, status, created_at')
      .or(`sender_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`)

    if (requestsError) {
      setPartnerLoadError('Gagal mengambil permintaan partner: ' + requestsError.message)
      setPartnersLoading(false)
      return
    }

    const preferenceByUser = Object.fromEntries(
      (preferenceRows || []).map((item) => [item.user_id, item])
    )

    const mappedPartners = (profileRows || []).map((item) => {
      const preference = preferenceByUser[item.id] || {}
      const name = item.full_name || 'Mahasiswa'
      return {
        id: item.id,
        name,
        university: item.university || 'Universitas belum diisi',
        major: item.major || 'Program studi belum diisi',
        semester: String(item.semester || '-'),
        subject: preference.course || '',
        topic: preference.topic || '',
        method: item.study_method || '',
        initials: name.trim().charAt(0).toUpperCase() || 'M',
        description: 'Mahasiswa yang terdaftar di STUDY BUDDY.',
      }
    })

    const requestMap = {}
    const incoming = []
    ;(requestRows || []).forEach((request) => {
      const otherUserId = request.sender_id === currentUser.id
        ? request.receiver_id
        : request.sender_id
      requestMap[otherUserId] = {
        id: request.id,
        status: request.status,
        direction: request.sender_id === currentUser.id ? 'sent' : 'received',
      }
      if (request.receiver_id === currentUser.id && request.status === 'pending') {
        incoming.push({
          ...request,
          partner: mappedPartners.find((partner) => partner.id === request.sender_id),
        })
      }
    })

    // Ambil ID pengguna yang permintaannya sudah diterima
const acceptedIds = [
  ...new Set(
    (requestRows || [])
      .filter((request) => request.status === 'accepted')
      .map((request) =>
        request.sender_id === currentUser.id
          ? request.receiver_id
          : request.sender_id
      )
  ),
]

// Buat daftar partner yang sudah diterima
const accepted = mappedPartners.filter((partner) =>
  acceptedIds.includes(partner.id)
)

setPartners(mappedPartners)
setPartnerRequests(requestMap)
setIncomingRequests(incoming)
setAcceptedPartners(accepted)
setPartnersLoading(false)
  }


  async function loadStudyRooms() {
    if (!currentUser) {
      setStudyRooms([])
      setSelectedRoom(null)
      setRoomPartner(null)
      return
    }

    setRoomsLoading(true)
    setRoomError('')

    const { data: rooms, error } = await supabase
      .from('study_rooms')
      .select('*')
      .or(
        `user_one.eq.${currentUser.id},user_two.eq.${currentUser.id}`
      )
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Gagal mengambil Study Room:', error.message)
      setRoomError(error.message)
      setRoomsLoading(false)
      return
    }

    setStudyRooms(rooms || [])

    if (!rooms || rooms.length === 0) {
      setSelectedRoom(null)
      setRoomPartner(null)
      setRoomsLoading(false)
      return
    }

    const room = rooms[0]
    setSelectedRoom(room)

    const partnerId =
      room.user_one === currentUser.id
        ? room.user_two
        : room.user_one

    const { data: partner, error: partnerError } = await supabase
      .from('profiles')
      .select('id, full_name, university, major')
      .eq('id', partnerId)
      .maybeSingle()

    if (partnerError) {
      console.error('Gagal mengambil profil partner:', partnerError.message)
      setRoomError(partnerError.message)
    } else {
      setRoomPartner(partner)
    }

    setRoomsLoading(false)
  }


async function openStudyRoomWithPartner(partner) {
  if (!currentUser) {
    alert('Silakan login terlebih dahulu.')
    return
  }

  if (!partner?.id) return

  // Pastikan urutan ID selalu sama di kedua akun.
  const [userOne, userTwo] = [
    currentUser.id,
    partner.id,
  ].sort()

  setRoomsLoading(true)
  setRoomError('')

  // Cari ruangan yang sudah pernah dibuat.
  const { data: existingRoom, error: searchError } =
    await supabase
      .from('study_rooms')
      .select('*')
      .eq('user_one', userOne)
      .eq('user_two', userTwo)
      .maybeSingle()

  if (searchError) {
    setRoomsLoading(false)
    setRoomError(searchError.message)
    alert('Gagal mencari Study Room: ' + searchError.message)
    return
  }

  let room = existingRoom

  // Buat ruangan hanya jika belum tersedia.
  if (!room) {
    const { data: newRoom, error: createError } =
      await supabase
        .from('study_rooms')
        .insert({
          user_one: userOne,
          user_two: userTwo,
        })
        .select()
        .single()

    if (createError) {
      // Jika akun lain membuat ruangan pada saat bersamaan,
      // cari kembali ruangan yang sudah dibuat.
      const { data: retryRoom, error: retryError } =
        await supabase
          .from('study_rooms')
          .select('*')
          .eq('user_one', userOne)
          .eq('user_two', userTwo)
          .maybeSingle()

      if (retryError || !retryRoom) {
        setRoomsLoading(false)
        alert('Gagal membuat Study Room: ' + createError.message)
        return
      }

      room = retryRoom
    } else {
      room = newRoom
    }
  }

  // Ambil profil partner.
  const { data: partnerProfile, error: profileError } =
    await supabase
      .from('profiles')
      .select('id, full_name, university, major')
      .eq('id', partner.id)
      .single()

  if (profileError) {
    setRoomsLoading(false)
    alert('Gagal mengambil profil partner: ' + profileError.message)
    return
  }

  // Tampilkan ruangan yang dipilih.
  setSelectedRoom(room)
  setRoomPartner(partnerProfile)
  setStudyRooms((previous) => [
    room,
    ...previous.filter((item) => item.id !== room.id),
  ])

  setChatMessages([])
  setChatInput('')
  setRoomsLoading(false)
  setActiveMenu('Study Room')

  alert('Study Room berhasil dibuka bersama ' + partnerProfile.full_name)
}



async function loadChatMessages() {
  if (!selectedRoom) {
    setChatMessages([])
    return
  }

  setChatLoading(true)

  const { data, error } = await supabase
    .from('study_messages')
    .select('*')
    .eq('room_id', selectedRoom.id)
    .order('created_at', { ascending: true })

  if (error) {
    console.error('Gagal mengambil pesan:', error.message)
    setChatLoading(false)
    return
  }

  setChatMessages(data || [])
  setChatLoading(false)
}



async function sendMessage(event) {
  event.preventDefault()

  if (!currentUser || !selectedRoom) {
    alert('Belum ada partner belajar yang terhubung.')
    return
  }

  const messageText = chatInput.trim()
  if (!messageText) return

  setChatLoading(true)

  const { data, error } = await supabase
    .from('study_messages')
    .insert({
      room_id: selectedRoom.id,
      sender_id: currentUser.id,
      message: messageText,
    })
    .select()
    .single()

  if (error) {
    alert('Pesan gagal dikirim: ' + error.message)
    setChatLoading(false)
    return
  }

  setChatMessages((previous) => {
    if (previous.some((item) => item.id === data.id)) {
      return previous
    }
    return [...previous, data]
  })

  setChatInput('')
  setChatLoading(false)
}




  
  async function sendPartnerRequest(receiverId) {
    if (!currentUser) {
      alert('Silakan login terlebih dahulu.')
      return
    }

    if (partnerRequests[receiverId]) return

    setPartnerActionBusy(true)

    const { data, error } = await supabase
      .from('partner_requests')
      .insert({
        sender_id: currentUser.id,
        receiver_id: receiverId,
        status: 'pending',
      })
      .select()
      .single()

    setPartnerActionBusy(false)

    if (error) {
      alert('Gagal mengirim permintaan: ' + error.message)
      return
    }

    setPartnerRequests((previous) => ({
      ...previous,
      [receiverId]: {
        id: data.id,
        status: data.status,
        direction: 'sent',
      },
    }))

    alert('Permintaan belajar berhasil dikirim!')
  }

  
async function respondToPartnerRequest(
  requestId,
  otherUserId,
  nextStatus
) {
  if (!currentUser) {
    alert('Silakan login terlebih dahulu.')
    return
  }

  setPartnerActionBusy(true)

  const { data, error } = await supabase
    .from('partner_requests')
    .update({ status: nextStatus })
    .eq('id', requestId)
    .eq('receiver_id', currentUser.id)
    .eq('status', 'pending')
    .select()
    .single()

  if (error) {
    setPartnerActionBusy(false)
    alert('Gagal memperbarui permintaan: ' + error.message)
    return
  }

  // Tidak membuat Study Room di sini.
  // Ruangan dibuat hanya saat partner dipilih.

  await loadPartners()

  setPartnerRequests((previous) => ({
    ...previous,
    [otherUserId]: {
      id: data.id,
      status: data.status,
      direction: 'received',
    },
  }))

  setIncomingRequests((previous) =>
    previous.filter((request) => request.id !== requestId)
  )

  setPartnerActionBusy(false)

  alert(
    nextStatus === 'accepted'
      ? 'Partner berhasil diterima! Silakan pilih partner di menu Study Room.'
      : 'Permintaan partner ditolak.'
  )
}


  useEffect(() => {
    if (currentUser) loadPartners()
  }, [currentUser])
  useEffect(() => {
    if (currentUser) {
     loadStudyRooms()
    }
  }, [currentUser])

useEffect(() => {
  if (!currentUser) return

  const channel = supabase
    .channel(`rooms-${currentUser.id}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'study_rooms',
      },
      () => {
        loadStudyRooms()
      }
    )
    .subscribe()

  return () => {
    supabase.removeChannel(channel)
  }
}, [currentUser?.id])



useEffect(() => {
  if (!selectedRoom?.id) return

  const channel = supabase
    .channel(`study-chat-${selectedRoom.id}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'study_messages',
        filter: `room_id=eq.${selectedRoom.id}`,
      },
      (payload) => {
        const newMessage = payload.new

        setChatMessages((previous) => {
          const alreadyExists = previous.some(
            (item) => item.id === newMessage.id
          )

          if (alreadyExists) return previous

          return [...previous, newMessage]
        })
      }
    )
    .subscribe()

  return () => {
    supabase.removeChannel(channel)
  }
}, [selectedRoom?.id])

  
useEffect(() => {
  if (!selectedRoom) {
    setChatMessages([])
    return
  }

  loadChatMessages()

  const channel = supabase
    .channel('study-room-' + selectedRoom.id)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'study_messages',
        filter: 'room_id=eq.' + selectedRoom.id,
      },
      (payload) => {
        const newMessage = payload.new

        setChatMessages((previous) => {
          if (previous.some((item) => item.id === newMessage.id)) {
            return previous
          }

          return [...previous, newMessage]
        })
      }
    )
    .subscribe()

  return () => {
    supabase.removeChannel(channel)
  }
}, [selectedRoom?.id])

  useEffect(() => {
    if (!timerRunning) return

    const interval = setInterval(() => {
      setSeconds((previous) => {
        if (previous <= 1) {
          clearInterval(interval)
          setTimerRunning(false)
          return 0
        }
        return previous - 1
      })
    }, 1000)

    return () => clearInterval(interval)
  }, [timerRunning])

  function formatTime(totalSeconds) {
    const minutes = Math.floor(totalSeconds / 60)
    const remainingSeconds = totalSeconds % 60

    return `${String(minutes).padStart(2, '0')}:${String(
      remainingSeconds
    ).padStart(2, '0')}`
  }

  async function handleLogin(event) {
    event.preventDefault()
    if (!email || !password) {
      alert('Silakan isi email dan password terlebih dahulu.')
      return
    }
    setAuthBusy(true)
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    setAuthBusy(false)
    if (error) {
      alert('Login gagal: ' + error.message)
      return
    }
    setCurrentUser(data.user)
    setLoggedIn(true)
    await loadUserData(data.user)
  }

  async function handleRegister(event) {
    event.preventDefault()
    if (!email || !password) {
      alert('Silakan isi email dan password terlebih dahulu.')
      return
    }
    if (password.length < 6) {
      alert('Password minimal 6 karakter.')
      return
    }
    setAuthBusy(true)
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: profile.name } },
    })
    setAuthBusy(false)
    if (error) {
      alert('Registrasi gagal: ' + error.message)
      return
    }
    setIsRegister(false)
    if (data.session && data.user) {
      setCurrentUser(data.user)
      setLoggedIn(true)
      await loadUserData(data.user)
      alert('Registrasi berhasil! Selamat datang di STUDY BUDDY.')
    } else {
      alert('Registrasi berhasil. Silakan cek email untuk verifikasi akun, lalu login.')
    }
  }

  function calculateMatch(partner) {
    let score = 0

    if (
      profile.subject.trim() &&
      partner.subject &&
      profile.subject.trim().toLowerCase() === partner.subject.toLowerCase()
    ) {
      score += 40
    }

    if (
      profile.topic.trim() &&
      partner.topic &&
      profile.topic.trim().toLowerCase() === partner.topic.toLowerCase()
    ) {
      score += 30
    }

    if (profile.semester && partner.semester && profile.semester === partner.semester) {
      score += 10
    }

    if (profile.method && partner.method && profile.method === partner.method) {
      score += 20
    }

    return score
  }

  function handleProfileChange(event) {
    const { name, value } = event.target

    setProfile((previous) => ({
      ...previous,
      [name]: value,
    }))
  }

  async function saveProfile(event) {
    event.preventDefault()
    if (!currentUser) return alert('Silakan login terlebih dahulu.')

    const { error: profileError } = await supabase.from('profiles').upsert({
      id: currentUser.id,
      full_name: profile.name,
      university: profile.university,
      major: profile.major,
      semester: Number(profile.semester),
      study_method: profile.method,
    })
    if (profileError) return alert('Gagal menyimpan profil: ' + profileError.message)

    const { error: deleteError } = await supabase
      .from('study_preferences')
      .delete()
      .eq('user_id', currentUser.id)
    if (deleteError) return alert('Profil tersimpan, tetapi preferensi gagal diperbarui: ' + deleteError.message)

    if (profile.subject.trim() && profile.topic.trim()) {
      const { error: preferenceError } = await supabase
        .from('study_preferences')
        .insert({ user_id: currentUser.id, course: profile.subject, topic: profile.topic })
      if (preferenceError) return alert('Profil tersimpan, tetapi preferensi gagal disimpan: ' + preferenceError.message)
    }

    setStudentName(profile.name)
    await loadPartners()
    alert('Profil berhasil disimpan ke Supabase!')
  }

  async function addSchedule(event) {
    event.preventDefault()
    if (!scheduleForm.title || !scheduleForm.date || !scheduleForm.time) {
      alert('Lengkapi semua data jadwal terlebih dahulu.')
      return
    }
    if (!currentUser) return alert('Silakan login terlebih dahulu.')

    const { data, error } = await supabase.from('study_schedules').insert({
      user_id: currentUser.id,
      title: scheduleForm.title,
      schedule_date: scheduleForm.date,
      schedule_time: scheduleForm.time,
      mode: scheduleForm.mode,
    }).select().single()
    if (error) return alert('Gagal menyimpan jadwal: ' + error.message)

    setSchedules((previous) => [...previous, {
      id: data.id,
      title: data.title,
      date: data.schedule_date,
      time: data.schedule_time,
      mode: data.mode || 'Online',
    }])
    setScheduleForm({ title: '', date: '', time: '', mode: 'Online' })
  }

  async function deleteSchedule(id) {
    const { error } = await supabase.from('study_schedules').delete().eq('id', id)
    if (error) return alert('Gagal menghapus jadwal: ' + error.message)
    setSchedules((previous) => previous.filter((schedule) => schedule.id !== id))
  }

  function sendMessage(event) {
    event.preventDefault()

    if (!chatInput.trim()) return

    setChatMessages((previous) => [
      ...previous,
      {
        id: Date.now(),
        sender: studentName,
        message: chatInput,
      },
    ])

    setChatInput('')
  }

  function renderDashboard() {
    return (
      <>
        <section className="welcome-banner">
          <div>
            <span className="eyebrow">YOUR STUDY JOURNEY STARTS HERE</span>
            <h1>Halo, {studentName}! 👋</h1>
            <p>
              Siap belajar dan berkembang bersama partner terbaikmu?
            </p>
            <button
              className="primary-button"
              onClick={() => setActiveMenu('Find Partner')}
            >
              Temukan Partner <span>→</span>
            </button>
          </div>

          <div className="welcome-illustration">📚</div>
        </section>

        <section className="stat-grid">
          <div className="stat-card">
            <div className="stat-icon purple">👥</div>
            <div>
              <p>Study Partners</p>
              <h2>{partners.length.toString().padStart(2, '0')}</h2>
              <span>Mahasiswa terdaftar</span>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon pink">📅</div>
            <div>
              <p>My Schedule</p>
              <h2>{schedules.length}</h2>
              <span>Jadwal belajar</span>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon blue">⏱️</div>
            <div>
              <p>Study Timer</p>
              <h2>25 min</h2>
              <span>Focus session</span>
            </div>
          </div>
        </section>

        <section className="content-card">
          <div className="section-heading">
            <div>
              <h2>Recommended Partners</h2>
              <p>Temukan teman belajar yang cocok denganmu.</p>
            </div>
            <button
              className="text-button"
              onClick={() => setActiveMenu('Find Partner')}
            >
              See all →
            </button>
          </div>

          <div className="mini-partner-grid">
            {partners.slice(0, 3).map((partner) => (
              <div className="mini-partner" key={partner.id}>
                <div className="avatar">{partner.initials}</div>
                <h3>{partner.name}</h3>
                <p>{partner.major} · Semester {partner.semester}</p>
                <strong>{calculateMatch(partner)}% Match</strong>
              </div>
            ))}
            {partners.length === 0 && (
              <p className="empty-text">Belum ada mahasiswa lain yang terdaftar. Ajak temanmu membuat akun STUDY BUDDY!</p>
            )}
          </div>
        </section>

        <section className="content-card">
          <div className="section-heading">
            <div>
              <h2>Upcoming Schedule</h2>
              <p>Jangan lupa jadwal belajarmu.</p>
            </div>
            <button
              className="text-button"
              onClick={() => setActiveMenu('My Schedule')}
            >
              See all →
            </button>
          </div>

          {schedules.length === 0 ? (
            <p className="empty-text">Belum ada jadwal belajar.</p>
          ) : (
            schedules.slice(0, 3).map((schedule) => (
              <div className="upcoming-item" key={schedule.id}>
                <div className="schedule-icon">📖</div>
                <div>
                  <h3>{schedule.title}</h3>
                  <p>
                    {schedule.date} · {schedule.time} · {schedule.mode}
                  </p>
                </div>
              </div>
            ))
          )}
        </section>
      </>
    )
  }

  function renderFindPartner() {
    return (
      <section className="page-content partner-page">
        <div className="page-heading">
          <span className="eyebrow">CONNECT & LEARN TOGETHER</span>
          <h1>Find Your Study Partner 💜</h1>
          <p>
            Kami mencocokkan teman belajar berdasarkan kesamaan
            mata kuliah, topik, semester, dan metode belajar.
          </p>
        </div>

        <div className="match-info">
          <span>✨</span>
          <div>
            <h3>Your matching preferences</h3>
            <p>
              {profile.subject || 'Mata kuliah belum diisi'} · {profile.topic || 'Topik belum diisi'} · Semester {profile.semester}
            </p>
          </div>
          <button
            className="text-button"
            onClick={() => setActiveMenu('My Profile')}
          >
            Edit Profile
          </button>
        </div>

        {incomingRequests.length > 0 && (
          <section className="content-card">
            <div className="section-heading">
              <div>
                <h2>Permintaan Partner Masuk</h2>
                <p>Mahasiswa yang ingin belajar bersama kamu.</p>
              </div>
            </div>
            {incomingRequests.map((request) => (
              <div className="upcoming-item" key={request.id}>
                <div className="avatar">
                  {request.partner?.initials || 'M'}
                </div>
                <div style={{ flex: 1 }}>
                  <h3>{request.partner?.name || 'Mahasiswa'}</h3>
                  <p>{request.partner?.major || 'Program studi belum diisi'} · ingin menjadi partner belajarmu</p>
                </div>
                <button
                  className="primary-button"
                  disabled={partnerActionBusy}
                  onClick={() => respondToPartnerRequest(request.id, request.sender_id, 'accepted')}
                >
                  Terima
                </button>
                <button
                  className="secondary-button"
                  disabled={partnerActionBusy}
                  onClick={() => respondToPartnerRequest(request.id, request.sender_id, 'rejected')}
                >
                  Tolak
                </button>
              </div>
            ))}
          </section>
        )}

        {partnersLoading && <p className="empty-text">Memuat daftar mahasiswa...</p>}
        {partnerLoadError && <p className="empty-text">{partnerLoadError}</p>}

        {!partnersLoading && !partnerLoadError && partners.length === 0 && (
          <div className="content-card">
            <p className="empty-text">
              Belum ada mahasiswa lain yang terdaftar. Ajak temanmu membuat akun dan melengkapi profil di STUDY BUDDY.
            </p>
          </div>
        )}

        <div className="partner-grid">
          {partners.map((partner) => {
            const match = calculateMatch(partner)
            const request = partnerRequests[partner.id]
            const buttonLabel = !request
              ? 'Connect Partner'
              : request.status === 'accepted'
                ? '✓ Partner Diterima'
                : request.status === 'rejected'
                  ? 'Permintaan Ditolak'
                  : request.direction === 'received'
                    ? 'Permintaan Masuk'
                    : '✓ Permintaan Terkirim'

            return (
              <article className="partner-card" key={partner.id}>
                <div className="partner-card-top">
                  <div className="avatar large">{partner.initials}</div>
                  <span className="match-badge">{match}% Match</span>
                </div>

                <h2>{partner.name}</h2>
                <p className="partner-university">{partner.university}</p>

                <div className="partner-details">
                  <p>🎓 {partner.major} · Semester {partner.semester}</p>
                  <p>📘 {partner.subject || 'Mata kuliah belum diisi'}</p>
                  <p>📝 {partner.topic || 'Topik belum diisi'}</p>
                  <p>💬 {partner.method || 'Metode belajar belum diisi'}</p>
                </div>

                <p className="partner-description">{partner.description}</p>

                <button
                  className={request ? 'secondary-button' : 'primary-button full-button'}
                  disabled={Boolean(request) || partnerActionBusy}
                  onClick={() => sendPartnerRequest(partner.id)}
                >
                  {buttonLabel}
                </button>
              </article>
            )
          })}
        </div>
      </section>
    )
  }

  function renderProfile() {
    return (
      <section className="page-content profile-page">
        <div className="page-heading">
          <span className="eyebrow">GET TO KNOW YOU</span>
          <h1>My Profile 👤</h1>
          <p>Lengkapi profil agar kami dapat menemukan partner yang sesuai.</p>
        </div>

        <form className="profile-form" onSubmit={saveProfile}>
          <div className="profile-avatar">
            {profile.name.charAt(0).toUpperCase() || 'P'}
          </div>

          <h2>Personal Information</h2>
          <p>Informasi ini digunakan untuk mencocokkan partner belajarmu.</p>

          <div className="profile-fields">
            <label>
              Nama Lengkap
              <input
                name="name"
                value={profile.name}
                onChange={handleProfileChange}
                required
              />
            </label>

            <label>
              Universitas
              <input
                name="university"
                value={profile.university}
                onChange={handleProfileChange}
                required
              />
            </label>

            <label>
              Program Studi
              <input
                name="major"
                value={profile.major}
                onChange={handleProfileChange}
                required
              />
            </label>

            <label>
              Semester
              <select
                name="semester"
                value={profile.semester}
                onChange={handleProfileChange}
              >
                {Array.from({ length: 14 }, (_, index) => (
                  <option key={index + 1} value={String(index + 1)}>
                    Semester {index + 1}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Mata Kuliah
              <input
                name="subject"
                value={profile.subject}
                onChange={handleProfileChange}
                placeholder="Contoh: Teori Peluang"
              />
            </label>

            <label>
              Topik yang Ingin Dipelajari
              <input
                name="topic"
                value={profile.topic}
                onChange={handleProfileChange}
                placeholder="Contoh: Distribusi Peluang"
              />
            </label>

            <label className="full-field">
              Metode Belajar Favorit
              <select
                name="method"
                value={profile.method}
                onChange={handleProfileChange}
              >
                <option>Diskusi Online</option>
                <option>Belajar Kelompok</option>
                <option>Belajar Tatap Muka</option>
                <option>Latihan Soal</option>
                <option>Diskusi dan Presentasi</option>
              </select>
            </label>
          </div>

          <button className="primary-button" type="submit">
            Save Profile
          </button>
        </form>
      </section>
    )
  }

  function renderSchedule() {
    return (
      <section className="page-content schedule-page">
        <div className="page-heading">
          <span className="eyebrow">PLAN YOUR LEARNING</span>
          <h1>My Schedule 📅</h1>
          <p>Atur waktu belajar agar kegiatanmu lebih terarah.</p>
        </div>

        <form className="schedule-form-card" onSubmit={addSchedule}>
          <h2>+ Add New Schedule</h2>

          <div className="schedule-fields">
            <label>
              Nama Kegiatan
              <input
                value={scheduleForm.title}
                onChange={(event) =>
                  setScheduleForm({
                    ...scheduleForm,
                    title: event.target.value,
                  })
                }
                placeholder="Contoh: Belajar Kalkulus"
                required
              />
            </label>

            <label>
              Tanggal
              <input
                type="date"
                value={scheduleForm.date}
                onChange={(event) =>
                  setScheduleForm({
                    ...scheduleForm,
                    date: event.target.value,
                  })
                }
                required
              />
            </label>

            <label>
              Waktu
              <input
                type="time"
                value={scheduleForm.time}
                onChange={(event) =>
                  setScheduleForm({
                    ...scheduleForm,
                    time: event.target.value,
                  })
                }
                required
              />
            </label>

            <label>
              Metode Belajar
              <select
                value={scheduleForm.mode}
                onChange={(event) =>
                  setScheduleForm({
                    ...scheduleForm,
                    mode: event.target.value,
                  })
                }
              >
                <option>Online</option>
                <option>Tatap Muka</option>
                <option>Belajar Mandiri</option>
              </select>
            </label>
          </div>

          <button className="primary-button" type="submit">
            Add Schedule
          </button>
        </form>

        <div className="content-card schedule-list">
          <div className="section-heading">
            <div>
              <h2>Your Study Plans</h2>
              <p>{schedules.length} jadwal tersimpan</p>
            </div>
          </div>

          {schedules.length === 0 ? (
            <p className="empty-text">
              Belum ada jadwal. Tambahkan jadwal belajarmu di atas!
            </p>
          ) : (
            schedules.map((schedule) => (
              <div className="schedule-card" key={schedule.id}>
                <div className="schedule-date-icon">📚</div>
                <div className="schedule-info">
                  <h3>{schedule.title}</h3>
                  <p>
                    📅 {schedule.date} · 🕒 {schedule.time}
                  </p>
                  <span>{schedule.mode}</span>
                </div>
                <button
                  className="delete-schedule"
                  onClick={() => deleteSchedule(schedule.id)}
                  type="button"
                >
                  Hapus
                </button>
              </div>
            ))
          )}
        </div>
      </section>
    )
  }

  function renderStudyRoom() {
    return (
      <section className="page-content study-room-page">
        <div className="page-heading">
          <span className="eyebrow">FOCUS MODE ON</span>
          <h1>Study Room 🏡</h1>
          <p>Belajar bersama, fokus bersama, dan capai tujuanmu.</p>
        </div>

<div className="content-card room-info-card">
  <h2>Partner Belajarmu 👥</h2>

  {roomsLoading ? (
    <p>Memuat ruang belajar...</p>
  ) : roomError ? (
    <p>Gagal memuat ruang belajar: {roomError}</p>
  ) : selectedRoom && roomPartner ? (
    <div>
      <h3>{roomPartner.full_name}</h3>
      <p>{roomPartner.university || 'Universitas belum diisi'}</p>
      <p>{roomPartner.major || 'Program studi belum diisi'}</p>
      <p>Status: Ruang belajar tersedia</p>
    </div>
  ) : (
    <p>
      Belum ada ruang belajar. Terima permintaan partner
      terlebih dahulu melalui menu Find Partner.
    </p>
  )}
</div>


        <div className="study-room-grid">
          <div className="timer-card">
            <span className="eyebrow">POMODORO STUDY TIMER</span>
            <div className="timer-circle">
              <strong>{formatTime(seconds)}</strong>
              <span>Focus Time</span>
            </div>

            <div className="timer-buttons">
              <button
                className="primary-button"
                onClick={() => {
                  if (seconds === 0) setSeconds(25 * 60)
                  setTimerRunning(true)
                }}
              >
                {timerRunning ? 'Running...' : 'Start'}
              </button>

              <button
                className="secondary-button"
                onClick={() => setTimerRunning(false)}
              >
                Pause
              </button>

              <button
                className="secondary-button"
                onClick={() => {
                  setTimerRunning(false)
                  setSeconds(25 * 60)
                }}
              >
                Reset
              </button>
            </div>

            <p className="timer-note">
              Tips: Fokus selama 25 menit, lalu istirahat sejenak.
            </p>
          </div>

          <div className="chat-card">
            <div className="chat-header">
              <div>
                <h2>Study Chat 💬</h2>
                <p>Ruang diskusi belajar</p>
              </div>
              <span className="online-dot">● Online</span>
            </div>

            <div className="chat-messages">
              {chatMessages.map((item) => (
                <div className="chat-message" key={item.id}>
                  <strong>
                    {item.sender_id === currentUser?.id
                      ? profile.name
                      : roomPartner?.full_name || 'Partner'}
                  </strong>
                  <p>{item.message}</p>
                </div>
              ))}
            </div>

            <form className="chat-input-area" onSubmit={sendMessage}>
              <input
                value={chatInput}
                onChange={(event) => setChatInput(event.target.value)}
                placeholder="Tulis pesan..."
              />
              <button type="submit">➤</button>
            </form>
          </div>
        </div>

        <div className="content-card study-tips">
          <h2>Study Room Guidelines ✨</h2>
          <ul>
            <li>Tentukan target belajar sebelum memulai.</li>
            <li>Gunakan timer agar lebih fokus.</li>
            <li>Saling menghargai pendapat partner.</li>
            <li>Berbagi catatan dan materi pembelajaran.</li>
          </ul>
        </div>
      </section>
    )
  }

    function renderPage() {
      if (activeMenu === 'Dashboard') return renderDashboard()
      if (activeMenu === 'Find Partner') return renderFindPartner()
      if (activeMenu === 'My Profile') return renderProfile()
      if (activeMenu === 'My Schedule') return renderSchedule()
      if (activeMenu === 'Study Room') return renderStudyRoom()

      return renderDashboard()
    }

    if (authLoading) {
      return <main className="auth-page"><section className="auth-card"><h2>Memuat STUDY BUDDY...</h2></section></main>
    }

    if (!loggedIn) {
      return (
        <main className="auth-page">
          <div className="auth-decoration decoration-one"></div>
          <div className="auth-decoration decoration-two"></div>

          <section className="auth-card">
            <div className="auth-brand">
              <div className="brand-logo">S</div>
              <span>STUDY BUDDY</span>
            </div>

            <div className="auth-illustration">📚</div>

            <span className="eyebrow">YOUR LEARNING COMPANION</span>
            <h1>{isRegister ? 'Create Your Account' : 'Welcome Back!'}</h1>
            <p className="auth-description">
              {isRegister
                ? 'Mulai perjalanan belajarmu bersama teman yang tepat.'
                : 'Find your study partner, reach your goals.'}
            </p>

            <form
              className="auth-form"
              onSubmit={isRegister ? handleRegister : handleLogin}
            >
              {isRegister && (
                <label>
                  Nama Lengkap
                  <input
                    value={profile.name}
                    onChange={(event) => {
                      setProfile({ ...profile, name: event.target.value })
                      setStudentName(event.target.value)
                    }}
                    placeholder="Masukkan nama lengkap"
                    required
                  />
                </label>
              )}

              <label>
                Email Address
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="nama@email.com"
                  required
                />
              </label>

              <label>
                Password
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Masukkan password"
                  required
                />
              </label>

              <button className="primary-button auth-submit" type="submit" disabled={authBusy}>
                {authBusy ? 'Memproses...' : isRegister ? 'Create Account' : 'Login to Account'} →
              </button>
            </form>

          <div className="auth-switch">
            {isRegister
              ? 'Sudah punya akun? '
              : 'Belum punya akun? '}
            <button onClick={() => setIsRegister(!isRegister)}>
              {isRegister ? 'Login di sini' : 'Register sekarang'}
            </button>
          </div>

          <p className="auth-footer">
            Made for students, by the love of learning 💜
          </p>
        </section>
      </main>
    )
  }

  return (
    <div className="dashboard-layout">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-logo">S</div>
          <div>
            <h2>STUDY BUDDY</h2>
            <span>Study Together</span>
          </div>
        </div>

        <div className="sidebar-label">MENU</div>

        <nav className="sidebar-nav">
          {[
            { name: 'Dashboard', icon: '⌂' },
            { name: 'Find Partner', icon: '♧' },
            { name: 'My Schedule', icon: '▦' },
            { name: 'Study Room', icon: '▣' },
            { name: 'My Profile', icon: '♙' },
          ].map((item) => (
            <button
              key={item.name}
              className={
                activeMenu === item.name
                  ? 'nav-item active'
                  : 'nav-item'
              }
              onClick={() => setActiveMenu(item.name)}
            >
              <span>{item.icon}</span>
              {item.name}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-help">
            <span>💜</span>
            <h3>Keep Learning!</h3>
            <p>Small steps lead to big achievements.</p>
          </div>

          <button
            className="logout-button"
            onClick={async () => {
              await supabase.auth.signOut()
              setLoggedIn(false)
              setCurrentUser(null)
              setActiveMenu('Dashboard')
              setPassword('')
            }}
          >
            ↪ Log Out
          </button>
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="dashboard-topbar">
          <div>
            <span className="topbar-greeting">Hello, {studentName}!</span>
            <p>Let's make today productive.</p>
          </div>

          <div className="topbar-profile">
            <div className="topbar-avatar">
              {studentName.charAt(0).toUpperCase()}
            </div>
            <div>
              <strong>{studentName}</strong>
              <span>{profile.major} Student</span>
            </div>
          </div>
        </header>

        <div className="dashboard-content">{renderPage()}</div>

        <footer className="main-footer">
          © 2026 STUDY BUDDY · Learn Together, Grow Together 💜
        </footer>
      </main>
    </div>
  )
}

export default App

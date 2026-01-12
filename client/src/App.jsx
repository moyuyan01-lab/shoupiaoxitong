import './App.css'
import { useEffect, useState } from 'react'

const API_BASE = 'http://localhost:3000/api'

function App() {
  const [tickets, setTickets] = useState([])
  const [orders, setOrders] = useState([])
  const [selectedTicketId, setSelectedTicketId] = useState('')
  const [selectedEvent, setSelectedEvent] = useState('')
  const [selectedSession, setSelectedSession] = useState('')
  const [view, setView] = useState('home') // home | detail
  const [step, setStep] = useState(1)
  const [quantity, setQuantity] = useState(1)
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const fetchTickets = async () => {
    try {
      const res = await fetch(`${API_BASE}/tickets`)
      const data = await res.json()
      setTickets(data)
    } catch (e) {
      setError('获取票种失败，请确认后端已启动')
    }
  }

  const fetchOrders = async () => {
    try {
      const res = await fetch(`${API_BASE}/orders`)
      const data = await res.json()
      setOrders(data)
    } catch (e) {
      // 订单失败不阻塞主流程
      console.error(e)
    }
  }

  useEffect(() => {
    fetchTickets()
    fetchOrders()
  }, [])

  const eventOptions = Array.from(new Set(tickets.map((t) => t.event))).filter(
    Boolean
  )

  const sessionOptions = Array.from(
    new Set(
      tickets
        .filter((t) => !selectedEvent || t.event === selectedEvent)
        .map((t) => t.session)
    )
  ).filter(Boolean)

  const filteredTickets = tickets.filter(
    (t) =>
      (!selectedEvent || t.event === selectedEvent) &&
      (!selectedSession || t.session === selectedSession)
  )

  const currentTicket = tickets.find((t) => String(t.id) === selectedTicketId)

  const handleEnterEvent = (eventName) => {
    setSelectedEvent(eventName)
    // 进入详情时自动选中该活动下的第一个场次和票种，方便用户快速操作
    const ticketsOfEvent = tickets.filter((t) => t.event === eventName)
    const firstSession = ticketsOfEvent[0]?.session || ''
    const firstTicket = ticketsOfEvent.find((t) => t.session === firstSession)
    setSelectedSession(firstSession)
    setSelectedTicketId(firstTicket ? String(firstTicket.id) : '')
    setQuantity(1)
    setStep(1)
    setError('')
    setSuccess('')
    setView('detail')
  }

  const handleBackHome = () => {
    setView('home')
    setStep(1)
    setError('')
    setSuccess('')
  }

  const handleNextStep = (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')

    if (!selectedEvent) {
      setError('请选择表演/活动')
      return
    }
    if (!selectedSession) {
      setError('请选择场次')
      return
    }
    if (!selectedTicketId) {
      setError('请选择票种')
      return
    }
    if (quantity <= 0) {
      setError('数量必须大于 0')
      return
    }
    if (currentTicket && currentTicket.stock < quantity) {
      setError('当前库存不足')
      return
    }
    setStep(2)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')

    if (!customerName.trim()) {
      setError('请输入购票人姓名')
      return
    }
    if (quantity <= 0) {
      setError('数量必须大于 0')
      return
    }

    setLoading(true)
    try {
      const res = await fetch(`${API_BASE}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticketId: Number(selectedTicketId),
          quantity: Number(quantity),
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
        }),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.message || '下单失败')
      }

      setSuccess('下单成功，已自动标记为已支付')
      setQuantity(1)
      setCustomerName('')
      setCustomerPhone('')
      setStep(1)
      setView('home')
      // 刷新库存和订单列表
      fetchTickets()
      fetchOrders()
    } catch (e) {
      setError(e.message || '下单失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>门票售卖系统</h1>
        <p>先在主页选择要参加的活动，再进入详情页完成购票</p>
        {view === 'detail' && (
          <button className="back-link" type="button" onClick={handleBackHome}>
            ← 返回活动列表
          </button>
        )}
      </header>

      <main className="app-main">
        <section className="card">
          {view === 'home' && (
            <>
              <h2>选择活动 / 演出</h2>
              {eventOptions.length === 0 ? (
                <p className="empty-text">暂无可售活动，请先在后端配置票种。</p>
              ) : (
                <div className="home-list">
                  {eventOptions.map((ev) => {
                    const ticketsOfEvent = tickets.filter((t) => t.event === ev)
                    const sessions = Array.from(
                      new Set(ticketsOfEvent.map((t) => t.session))
                    )
                    return (
                      <div
                        key={ev}
                        className="event-card"
                        onClick={() => handleEnterEvent(ev)}
                      >
                        <h3>{ev}</h3>
                        <p className="event-sessions">
                          场次：
                          {sessions.join(' / ')}
                        </p>
                        <p className="event-tickets">
                          票种数：{ticketsOfEvent.length}
                        </p>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleEnterEvent(ev)
                          }}
                        >
                          进入购票
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </>
          )}

          {view === 'detail' && (
            <>
              <h2>在线购票</h2>

              <div className="steps">
                <div className={`step ${step === 1 ? 'active' : ''}`}>
                  <span>1</span> 选择场次和票种
                </div>
                <div className={`step ${step === 2 ? 'active' : ''}`}>
                  <span>2</span> 填写购票人信息
                </div>
              </div>

              {step === 1 && (
            <form onSubmit={handleNextStep} className="ticket-form">
              <div className="form-group">
                <label>表演 / 活动</label>
                <select
                  value={selectedEvent}
                  onChange={(e) => {
                    setSelectedEvent(e.target.value)
                    setSelectedSession('')
                    setSelectedTicketId('')
                  }}
                >
                  <option value="">请选择表演/活动</option>
                  {eventOptions.map((ev) => (
                    <option key={ev} value={ev}>
                      {ev}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>场次</label>
                <select
                  value={selectedSession}
                  onChange={(e) => {
                    setSelectedSession(e.target.value)
                    setSelectedTicketId('')
                  }}
                  disabled={!selectedEvent}
                >
                  <option value="">请选择场次</option>
                  {sessionOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>票种</label>
                <select
                  value={selectedTicketId}
                  onChange={(e) => setSelectedTicketId(e.target.value)}
                  disabled={!selectedSession}
                >
                  <option value="">请选择票种</option>
                  {filteredTickets.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}（¥{t.price}，剩余 {t.stock}）
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>数量</label>
                <input
                  type="number"
                  min="1"
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                />
              </div>

              {currentTicket && (
                <div className="summary">
                  <div>已选表演：{currentTicket.event}</div>
                  <div>场次时间：{currentTicket.session}</div>
                  <div>
                    票种：{currentTicket.name}（¥{currentTicket.price}）
                  </div>
                </div>
              )}

              {error && <div className="msg msg-error">{error}</div>}
              {success && <div className="msg msg-success">{success}</div>}

              <button type="submit">下一步：填写购票人信息</button>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={handleSubmit} className="ticket-form">
              {currentTicket && (
                <div className="summary summary-header">
                  <div>表演：{currentTicket.event}</div>
                  <div>场次：{currentTicket.session}</div>
                  <div>
                    票种：{currentTicket.name} × {quantity}（单价 ¥
                    {currentTicket.price}）
                  </div>
                </div>
              )}

              <div className="form-group">
                <label>购票人姓名</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>手机号（选填）</label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                />
              </div>

              {error && <div className="msg msg-error">{error}</div>}
              {success && <div className="msg msg-success">{success}</div>}

              <div className="actions">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setStep(1)}
                  disabled={loading}
                >
                  上一步
                </button>
                <button type="submit" disabled={loading}>
                  {loading ? '提交中...' : '确认下单'}
                </button>
              </div>
            </form>
          )}
            </>
          )}
        </section>

        <section className="card">
          <h2>订单列表</h2>
          {orders.length === 0 ? (
            <p className="empty-text">暂无订单</p>
          ) : (
            <table className="orders-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>票种</th>
                  <th>数量</th>
                  <th>姓名</th>
                  <th>状态</th>
                  <th>时间</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td>{o.id}</td>
                    <td>
                      {o.ticket_name}（¥{o.ticket_price}）
                    </td>
                    <td>{o.quantity}</td>
                    <td>{o.customer_name}</td>
                    <td>{o.status === 'paid' ? '已支付' : o.status}</td>
                    <td>{new Date(o.created_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </main>
    </div>
  )
}

export default App

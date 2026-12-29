const WARNA = ['#0b6b4f', '#4f9079', '#8fb8a7', '#6f8078', '#2c4a3e', '#b9cfc5']

const Toples = ({ x, y, warna }) => (
  <>
    <path fill={warna} d={`M${x + 4} ${y - 58}h38q6 8 6 16v42h-50v-42q0-8 6-16z`} />
    <path fill="#14201b" d={`M${x + 6} ${y - 70}h34v12h-34z`} />
    <path fill="#14201b" opacity=".14" d={`M${x + 34} ${y - 56}h8q6 8 6 14v42h-14z`} />
  </>
)
const Kaleng = ({ x, y, warna }) => (
  <>
    <path fill={warna} d={`M${x} ${y - 46}h40v46h-40z`} />
    <path fill="#14201b" opacity=".16" d={`M${x + 29} ${y - 46}h11v46h-11z`} />
    <path fill="#fff" opacity=".75" d={`M${x} ${y - 32}h40v16h-40z`} />
    <path fill="#5d7067" d={`M${x} ${y - 49}h40v5h-40z`} />
  </>
)
const Botol = ({ x, y, warna }) => (
  <>
    <path fill={warna} d={`M${x + 9} ${y - 86}h12v20q9 6 9 16v50h-30v-50q0-10 9-16z`} />
    <path fill="#14201b" d={`M${x + 8} ${y - 92}h14v8h-14z`} />
    <path fill="#fff" opacity=".7" d={`M${x} ${y - 40}h30v22h-30z`} />
  </>
)
const Dus = ({ x, y, warna }) => (
  <>
    <path fill={warna} d={`M${x} ${y - 64}h58v64h-58z`} />
    <path fill="#14201b" opacity=".14" d={`M${x + 44} ${y - 64}h14v64h-14z`} />
    <path fill="#fff" opacity=".6" d={`M${x + 8} ${y - 52}h28v7h-28zM${x + 8} ${y - 40}h20v5h-20z`} />
  </>
)

const BARANG = [[Toples, 58], [Kaleng, 46], [Botol, 37], [Dus, 66]]

function Rak({ y, geser }) {
  const isi = []
  let x = 14
  for (let i = geser; x < 640; i++) {
    const kelompok = Math.floor(i / 3)
    const [Barang, lebar] = BARANG[kelompok % BARANG.length]
    isi.push(<Barang key={i} x={x} y={y} warna={WARNA[(kelompok + geser) % WARNA.length]} />)
    x += lebar + (i % 3 === 2 ? 12 : 0)
  }
  return (
    <>
      {isi}
      <path fill="#33463d" d={`M0 ${y}h650v12H0z`} />
      <path fill="#14201b" opacity=".13" d={`M0 ${y + 12}h650v16H0z`} />
    </>
  )
}

function Renteng({ x, urutan }) {
  return (
    <>
      <path stroke="#5d7067" strokeWidth="2" d={`M${x + 19} 96v24`} />
      {[0, 1, 2].map((j) => (
        <g key={j}>
          <path fill={WARNA[(urutan + j) % 3]} d={`M${x} ${120 + j * 34}h38v32h-38z`} />
          <path fill="#fff" opacity=".7" d={`M${x + 7} ${129 + j * 34}h24v9h-24z`} />
        </g>
      ))}
    </>
  )
}

export default function RakToko({ className }) {
  return (
    <svg viewBox="0 0 650 720" preserveAspectRatio="xMidYMin slice" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="cahaya-toko" x2="0" y2="1">
          <stop stopColor="#fff" /><stop offset=".35" stopColor="#e3ebe7" /><stop offset="1" stopColor="#9fb5aa" />
        </linearGradient>
      </defs>
      <path fill="url(#cahaya-toko)" d="M0 0h650v720H0z" />
      {[70, 132, 194, 456, 518, 580].map((x, i) => <Renteng key={x} x={x} urutan={i} />)}
      <path fill="#33463d" d="M236 92h178v10H236z" />
      <path fill="#fff" stroke="#9db3a8" strokeWidth="2" d="M246 102h158v13H246z" />
      <Rak y={332} geser={0} />
      <Rak y={452} geser={4} />
      <Rak y={572} geser={9} />
      <path fill="#23362d" d="M0 628h650v92H0z" />
      <path fill="#41564c" d="M0 616h650v16H0z" />
    </svg>
  )
}

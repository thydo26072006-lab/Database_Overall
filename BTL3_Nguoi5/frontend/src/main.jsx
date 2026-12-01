import {createRoot} from 'react-dom/client';
import {useEffect,useState} from 'react';
import RecipePanel from './components/RecipePanel.jsx';
import {recipes} from './services/congThuc.js';
import './style.css';
function App(){
 const [items,setItems]=useState([]),[selected,setSelected]=useState(''),[error,setError]=useState('');
 useEffect(()=>{const c=new AbortController();recipes.items(c.signal).then(rows=>{const map=new Map();for(const r of rows){if(!map.has(r.MaMon))map.set(r.MaMon,{maMon:r.MaMon,tenMon:r.TenMon,sizes:[]});map.get(r.MaMon).sizes.push({maSize:r.MaSize});}setItems([...map.values()]);setSelected(map.has('TRA_SUA')?'TRA_SUA':map.keys().next().value??'');}).catch(e=>{if(!c.signal.aborted)setError(e.message)});return()=>c.abort();},[]);
 const item=items.find(i=>i.maMon===selected);
 return <main><h1>Quản lý công thức và định lượng</h1><p>Yêu cầu 2 – Minh họa Trigger trên dữ liệu SQL Server của nhóm</p>{error&&<p role="alert">{error}</p>}<label>Món <select value={selected} onChange={e=>setSelected(e.target.value)}>{items.map(i=><option key={i.maMon} value={i.maMon}>{i.tenMon} ({i.maMon})</option>)}</select></label>{item&&<RecipePanel key={item.maMon} item={item}/>}</main>;
}
createRoot(document.getElementById('root')).render(<App/>);
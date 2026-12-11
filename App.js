import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Alert, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js`;

export default function App() {
  const [stock, setStock] = useState([]);
  const [orders, setOrders] = useState([]);
  const [searchName, setSearchName] = useState('');
  const [searchColor, setSearchColor] = useState('');
  const [orderName, setOrderName] = useState('');
  const [orderColor, setOrderColor] = useState('');
  const [orderQty, setOrderQty] = useState('1');
  const [page, setPage] = useState('stock');

  useEffect(() => { loadData(); }, []);
  const loadData = async () => {
    const s = await AsyncStorage.getItem('FURNITURE_FINAL');
    const o = await AsyncStorage.getItem('FURNITURE_ORDERS_FINAL');
    if (s) setStock(JSON.parse(s));
    if (o) setOrders(JSON.parse(o));
  };
  const saveStock = async (n) => { setStock(n); await AsyncStorage.setItem('FURNITURE_FINAL', JSON.stringify(n)); };
  const saveOrders = async (n) => { setOrders(n); await AsyncStorage.setItem('FURNITURE_ORDERS_FINAL', JSON.stringify(n)); };

  const pickPDFDirect = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
      if (res.canceled) return;
      const uri = res.assets[0].uri;
      const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
      const loadingTask = getDocument({ data: atob(base64) });
      const pdf = await loadingTask.promise;
      let allLines = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        let yMap = {};
        content.items.forEach(item => {
          const y = Math.round(item.transform[5]);
          const x = Math.round(item.transform[4]);
          if (!yMap[y]) yMap[y] = [];
          yMap[y].push({ x, str: item.str });
        });
        Object.keys(yMap).sort((a,b)=>b-a).forEach(y => {
          const row = yMap[y].sort((a,b)=>a.x-b.x).map(o=>o.str).join('|');
          if (row.trim().length > 10) allLines.push(row);
        });
      }
      const parsed = [];
      let currentColors = [];
      let currentCompany = 'GENERAL';
      allLines.forEach(line => {
        if (line.includes('CAPTAIN') || line.includes('ROYAL') || line.includes('SAPPHIRE') || line.includes('NUCLEUS') || line.includes('NATIONAL')) {
          currentCompany = line.replace(/\|/g,' ').trim(); return;
        }
        if (line.toUpperCase().includes('PRODUCT NAME') || (line.includes('S.W.') && line.includes('QTY'))) {
          const parts = line.split('|').map(p=>p.trim()).filter(Boolean);
          currentColors = parts.filter(p => p !== 'PRODUCT NAME' && p !== 'QTY.' && p !== 'QTY' && isNaN(parseInt(p)) && p.length < 15);
          return;
        }
        if (currentColors.length === 0) return;
        const parts = line.split('|').map(p=>p.trim()).filter(Boolean);
        if (parts.length < 3) return;
        const name = parts[0];
        if (name.length < 4 || name.toUpperCase().includes('TOTAL')) return;
        const numbers = parts.slice(1).map(n => parseInt(n.replace(/[^0-9]/g,'')) || 0);
        const total = numbers[numbers.length-1] || 0;
        const colors = {};
        currentColors.forEach((c, idx) => { if (numbers[idx] !== undefined) colors[c] = numbers[idx]; });
        parsed.push({ name, company: currentCompany, colors, total });
      });
      if (parsed.length === 0) { Alert.alert('PDF padh li, par product nahi mile'); return; }
      await saveStock(parsed);
      Alert.alert('Ho Gaya!', `PDF se ${parsed.length} product nikal liye!`);
      setPage('stock');
    } catch (e) { Alert.alert('Error', e.message); }
  };

  const filtered = stock.filter(i => i.name.toLowerCase().includes(searchName.toLowerCase()));
  const placeOrder = () => {
    if (!orderName) return Alert.alert('Naam likh');
    const found = stock.find(s => s.name.toLowerCase() === orderName.toLowerCase() || s.name.toLowerCase().includes(orderName.toLowerCase()));
    if (!found) {
      Alert.alert('NO - Product Nahi Hai!', `${orderName} list me nahi hai. Fir bhi likh du?`, [{text:'Cancel'}, {text:'Haan Likho', onPress: () => saveOrders([...orders, {name:orderName, color:orderColor, qty:orderQty, status:'NO'}])}]);
      return;
    }
    const colorKey = Object.keys(found.colors).find(c => c.toLowerCase() === orderColor.toLowerCase() || c.toLowerCase().includes(orderColor.toLowerCase()));
    const qty = colorKey ? found.colors[colorKey] : 0;
    if (qty > 0) {
      saveOrders([...orders, {name:found.name, color:colorKey||orderColor, qty:orderQty, status:`YES - ${colorKey} me ${qty} HAI`}]);
      Alert.alert('YES - HAI!', `${found.name} - ${colorKey} me ${qty} pcs hai. Total: ${found.total}`);
    } else {
      Alert.alert(`NO - ${orderColor} Me Nahi Hai!`, `${found.name} ka ${orderColor} me 0 hai. Fir bhi likh du?`, [{text:'Cancel'}, {text:'Haan, Fir Bhi Likho', onPress: () => saveOrders([...orders, {name:found.name, color:orderColor, qty:orderQty, status:`NO - ${orderColor} ME 0`}])}]);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.header}>FURNITURE STOCK</Text>
      <Text style={{textAlign:'center', color:'green', fontWeight:'bold'}}>SEEDHA PDF WALA - OFFLINE</Text>
      <Text style={styles.sub}>Total: {stock.length} | Orders: {orders.length}</Text>
      <View style={styles.tabRow}>
        <TouchableOpacity onPress={()=>setPage('stock')} style={[styles.tab, page==='stock' && styles.tabActive]}><Text>STOCK</Text></TouchableOpacity>
        <TouchableOpacity onPress={()=>setPage('order')} style={[styles.tab, page==='order' && styles.tabActive]}><Text>ORDER</Text></TouchableOpacity>
        <TouchableOpacity onPress={()=>setPage('upload')} style={[styles.tab, page==='upload' && styles.tabActive]}><Text>PDF DALO</Text></TouchableOpacity>
      </View>
      {page==='stock' && <ScrollView>
        <TextInput placeholder="Product - CALIBER, CHARM" value={searchName} onChangeText={setSearchName} style={styles.input}/>
        <TextInput placeholder="Color - S.W., GRN, BLK" value={searchColor} onChangeText={setSearchColor} style={styles.input}/>
        {filtered.slice(0,50).map((item,i)=>(
          <View key={i} style={styles.card}>
            <Text style={{fontWeight:'bold'}}>{item.name} - Total: {item.total}</Text>
            <Text style={{fontSize:10, color:'#666'}}>{item.company}</Text>
            {Object.entries(item.colors).filter(([c,q])=>q>0 && (searchColor===''||c.toLowerCase().includes(searchColor.toLowerCase()))).map(([c,q])=>(
              <Text key={c}>• {c} : {q} ✅</Text>
            ))}
          </View>
        ))}
      </ScrollView>}
      {page==='order' && <ScrollView>
        <TextInput placeholder="Product" value={orderName} onChangeText={setOrderName} style={styles.input}/>
        <TextInput placeholder="Color" value={orderColor} onChangeText={setOrderColor} style={styles.input}/>
        <TextInput placeholder="Qty" value={orderQty} onChangeText={setOrderQty} keyboardType="numeric" style={styles.input}/>
        <TouchableOpacity onPress={placeOrder} style={styles.btn}><Text style={{color:'white', fontWeight:'bold'}}>CHECK + ORDER LIKHO</Text></TouchableOpacity>
        {orders.map((o,i)=>(<View key={i} style={styles.card}><Text>{o.name} - {o.color} - Qty:{o.qty}</Text><Text>{o.status}</Text></View>))}
      </ScrollView>}
      {page==='upload' && <View>
        <TouchableOpacity onPress={pickPDFDirect} style={styles.btn}><Text style={{color:'white', fontWeight:'bold'}}>PDF SELECT KARO</Text></TouchableOpacity>
        <Text style={{color:'#666', marginTop:10}}>Bas select karo, app khud padh legi. 100% Offline.</Text>
      </View>}
    </View>
  );
}
const styles = StyleSheet.create({
  container:{flex:1, padding:15, paddingTop:40, backgroundColor:'#f5f5f5'},
  header:{fontSize:20, fontWeight:'bold', textAlign:'center'},
  sub:{textAlign:'center', marginVertical:8},
  tabRow:{flexDirection:'row', marginBottom:12},
  tab:{backgroundColor:'#

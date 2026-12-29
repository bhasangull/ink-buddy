import {mount} from 'svelte';
import InkBuddy from './components/lab/InkBuddy.svelte';

const locale = new URLSearchParams(location.search).get('lang') === 'tr' ? 'tr' : 'en';
document.documentElement.lang = locale;
mount(InkBuddy, {target:document.getElementById('app')!,props:{locale}});

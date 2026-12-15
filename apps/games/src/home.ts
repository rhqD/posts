import {preferred,remember,realmButton} from './realm-picker'
document.querySelector('main nav')!.before(realmButton(preferred(),remember))

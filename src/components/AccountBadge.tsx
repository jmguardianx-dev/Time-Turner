import { useState } from 'react';
import { CheckCircle2, UserRound } from 'lucide-react';
import { AppSettings, AsfBotSnapshot } from '../types';
import { SignInState, avatarUrl } from '../lib/signin';

interface AccountBadgeProps {
  settings: AppSettings;
  bot: AsfBotSnapshot | null;
  signIn: SignInState;
  accountName: string;
}

/** Which Steam account is connected — or was last connected — with its name, login and Steam ID. */
export function AccountBadge({ settings, bot, signIn, accountName }: AccountBadgeProps) {
  const online = signIn.phase === 'connected';
  const linked = settings.linkedAccount;
  const picture = avatarUrl(online ? bot?.AvatarHash : linked?.avatarHash);
  const [brokenPicture, setBrokenPicture] = useState('');
  const steamId = (online ? bot?.s_SteamID : linked?.steamId) || '';
  const known = online || linked || settings.account.steamLogin;

  return (
    <div className="account-badge">
      <div className={`account-avatar ${online ? 'online' : ''}`}>
        {picture && picture !== brokenPicture ? (
          <img src={picture} alt="" onError={() => setBrokenPicture(picture)} />
        ) : (
           <UserRound size={24} />
        )}
      </div>
      <div style={{ minWidth: 0 }}>
        <div className="account-name">{known ? accountName : 'No Steam account yet'}</div>
        <div className={`account-state ${online ? 'online' : ''}`}>
          {online ? (
            <>
              <CheckCircle2 size={14} /> Connected to Steam
            </>
          ) : linked ? (
            `Not connected · last connected ${new Date(linked.lastConnectedAt).toLocaleString()}`
          ) : (
            'Not connected'
          )}
        </div>
        {(settings.account.steamLogin || steamId) && (
          <div className="account-ids">
            {settings.account.steamLogin && <span>Login name: {settings.account.steamLogin}</span>}
            {steamId && <span className="tabular">Steam ID: {steamId}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

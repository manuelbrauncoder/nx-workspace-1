import { Me } from '../auth/me';

/** A demo account: signed in without email and password, deleted with its data at `expiresAt`. */
export interface Demo {
  expiresAt: Date;
}

/** The account a demo start created and signed in. */
export interface DemoStart {
  me: Me;
  demo: Demo;
}

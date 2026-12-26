#!/usr/bin/env bash
# Single source of truth for the isolation verdict wording printed by the
# Android acceptance harness.
#
# A lone local IPv4 canary port probe never proves DNS/IPv6/HTTPS/UDP
# default-deny. Complete security acceptance additionally requires an
# authorized controllable network layer that verifies all of those while
# allowing only the fixture origins; this harness cannot provide that.
isolation_verdict_label() {
  local fixture_only="$1"
  local direct_state="$2"
  if [ "$fixture_only" = "1" ]; then
    printf '%s' "fixture-only; NOT a security-isolation pass (OS DNS/IPv4/IPv6/HTTPS/UDP default-deny not verified)"
    return 0
  fi
  case "$direct_state" in
    blocked)
      printf '%s' "local IPv4 direct-canary probe explicitly rejected; OS DNS/IPv6/HTTPS/UDP default-deny still NOT verified — not a complete security-isolation pass" ;;
    reachable)
      printf '%s' "direct-canary probe REACHABLE; NOT isolated" ;;
    *)
      printf '%s' "direct-canary probe not confirmed (${direct_state:-unknown}); NOT isolated" ;;
  esac
}

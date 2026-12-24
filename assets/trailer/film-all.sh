#!/bin/sh
# Films every shot, a few at a time, for edit.py. Needs `npm run view` in another window, and the private board photo.
# sh assets/trailer/film-all.sh
film() { node assets/trailer/film.ts "$@" 2>&1 | grep -v "404\|Warning\|trace-warn"; }
rm -rf artifacts/trailer/flight artifacts/trailer/growth artifacts/trailer/photo artifacts/trailer/finale
(film replay; film check) & (film play; film forecast; film results) &
(film flight 1 0.0 0.5; film growth 1 0.0 0.5; film photo 1 0.0 0.5; film finale 1 0.0 0.5) &
(film flight 1 0.5 1; film growth 1 0.5 1; film photo 1 0.5 1; film finale 1 0.5 1) &
wait

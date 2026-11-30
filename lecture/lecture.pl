#!/usr/bin/perl
use strict; use warnings; use DynaLoader;
my ($lib, $quoi) = @ARGV;
my %fn = (lire => 'astro_lecture', bascule => 'astro_bascule', suivant => 'astro_suivant', precedent => 'astro_precedent');
die "usage: lecture.pl <lib> lire|bascule|suivant|precedent\n" unless $lib && $quoi && $fn{$quoi};
my $h = DynaLoader::dl_load_file($lib, 0) or die "chargement impossible: " . DynaLoader::dl_error() . "\n";
my $s = DynaLoader::dl_find_symbol($h, $fn{$quoi}) or die "symbole absent\n";
DynaLoader::dl_install_xsub('main::appel', $s);
appel();

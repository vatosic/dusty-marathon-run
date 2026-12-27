import sys
v=[a.split('|') for a in sys.argv[2:]]
print(open('.github/workflows/diag-ios.yml').read().split('        include:')[0]+'        include:\n'+''.join('          - { name: %s, q: "%s" }\n'%(n,q) for n,q in v)+'''    name: ${{ matrix.name }}
    steps:
      - uses: actions/checkout@v7
      - run: bash diag/run.sh "${{ matrix.q }}" %s
'''%sys.argv[1],end='')
